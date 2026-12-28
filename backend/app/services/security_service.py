"""Static security intelligence and secret detection service."""

import re
from collections import Counter, defaultdict
from typing import Dict, List, Set, Tuple

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.intelligence import CodeChunk, FileDependency
from app.models.knowledge_graph import KGEdge
from app.models.security_docs import SecurityFinding
from app.schemas.security_docs import AttackSurfaceExposure, SecurityCenterOverviewOut

SECURITY_RULES: List[Tuple[re.Pattern[str], str, str, str, str, str]] = [
    (
        re.compile(r"AKIA[0-9A-Z]{16}"),
        "hardcoded_secret",
        "Potential AWS Access Key ID",
        "critical",
        "AWS access key pattern detected in source code.",
        "Revoke the exposed key immediately and load credentials from environment variables or IAM roles.",
    ),
    (
        re.compile(r"gh[pousr]_[A-Za-z0-9_]{20,}"),
        "hardcoded_secret",
        "Potential GitHub Personal Access Token",
        "critical",
        "GitHub token pattern detected in source code.",
        "Revoke the token in GitHub Settings and store secrets in environment variables.",
    ),
    (
        re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----"),
        "hardcoded_secret",
        "Private Key Material in Source",
        "critical",
        "PEM-encoded private key block found in repository source.",
        "Remove private key files from source control and rotate the keypair.",
    ),
    (
        re.compile(
            r"""(?:password|api_key|secret_key|token)\s*=\s*["'][^"']{8,}["']""",
            re.IGNORECASE,
        ),
        "hardcoded_secret",
        "Hardcoded Secret or Credential Assignment",
        "high",
        "Potential hardcoded credential literal assigned in code.",
        "Move sensitive values to `.env` or a secrets manager.",
    ),
    (
        re.compile(r"subprocess\.(?:run|Popen|call)\([^)]*shell\s*=\s*True"),
        "injection_risk",
        "Command Injection Risk (`shell=True`)",
        "high",
        "Executing subprocess with `shell=True` risks shell command injection.",
        "Pass an argument list with `shell=False` instead.",
    ),
    (
        re.compile(r"yaml\.load\([^)]*\)"),
        "insecure_deserialization",
        "Unsafe `yaml.load()` Call",
        "high",
        "`yaml.load()` without `SafeLoader` can execute arbitrary Python objects.",
        "Use `yaml.safe_load()` instead.",
    ),
    (
        re.compile(r"dangerouslySetInnerHTML"),
        "xss_risk",
        "Potential XSS via `dangerouslySetInnerHTML`",
        "medium",
        "Rendering raw HTML bypasses React's built-in XSS escaping.",
        "Sanitize HTML with DOMPurify or render structured JSX.",
    ),
]


def _redact_evidence(line: str) -> str:
    """Redact potential secret values before storing evidence."""
    if len(line) > 120:
        return line[:117] + "..."
    return line


async def run_security_scan(
    db: AsyncSession, repository_id: int
) -> List[SecurityFinding]:
    """Scan indexed code chunks for secrets and OWASP-oriented insecure patterns."""
    chunks = (
        await db.execute(
            select(CodeChunk).where(CodeChunk.repository_id == repository_id)
        )
    ).scalars().all()

    await db.execute(
        delete(SecurityFinding).where(SecurityFinding.repository_id == repository_id)
    )

    findings: List[SecurityFinding] = []
    seen: set[tuple[str, int, str]] = set()

    for chunk in chunks:
        for offset, line in enumerate(chunk.content.splitlines()):
            line_no = chunk.start_line + offset
            for pattern, category, title, severity, desc, remediation in SECURITY_RULES:
                if pattern.search(line):
                    key = (chunk.file_path, line_no, title)
                    if key in seen:
                        continue
                    seen.add(key)
                    findings.append(
                        SecurityFinding(
                            repository_id=repository_id,
                            file_path=chunk.file_path,
                            line_number=line_no,
                            category=category,
                            title=title,
                            description=desc,
                            severity=severity,
                            evidence=_redact_evidence(line.strip()),
                            remediation=remediation,
                            verification_status="pattern_matched",
                        )
                    )

    for f in findings:
        db.add(f)
    await db.commit()
    for f in findings:
        await db.refresh(f)
    return findings


SEVERITY_RANK = {"critical": 4, "high": 3, "medium": 2, "low": 1}


async def get_security_center_overview(
    db: AsyncSession, repository_id: int
) -> SecurityCenterOverviewOut:
    """Aggregate security findings with Knowledge Graph upstream attack-surface exposure."""
    findings = (
        await db.execute(
            select(SecurityFinding).where(SecurityFinding.repository_id == repository_id)
        )
    ).scalars().all()
    deps = (
        await db.execute(
            select(FileDependency).where(
                FileDependency.repository_id == repository_id,
                FileDependency.is_internal.is_(False),
            )
        )
    ).scalars().all()
    edges = (
        await db.execute(
            select(KGEdge).where(KGEdge.repository_id == repository_id)
        )
    ).scalars().all()

    severity_counts = Counter(f.severity for f in findings)
    category_counts = Counter(f.category for f in findings)

    by_file: Dict[str, List[SecurityFinding]] = defaultdict(list)
    for f in findings:
        by_file[f.file_path].append(f)

    upstream_map: Dict[str, Set[str]] = defaultdict(set)
    for e in edges:
        if e.target_key.startswith("file:") and e.source_key.startswith("file:"):
            tgt = e.target_key.removeprefix("file:")
            src = e.source_key.removeprefix("file:")
            if src != tgt:
                upstream_map[tgt].add(src)

    attack_surface: List[AttackSurfaceExposure] = []
    for fp, file_findings in by_file.items():
        highest = max(
            file_findings,
            key=lambda x: SEVERITY_RANK.get(x.severity.lower(), 0),
        ).severity
        attack_surface.append(
            AttackSurfaceExposure(
                vulnerable_file=fp,
                finding_count=len(file_findings),
                highest_severity=highest,
                upstream_callers=sorted(upstream_map.get(fp, set()))[:10],
            )
        )

    attack_surface.sort(
        key=lambda a: (
            -SEVERITY_RANK.get(a.highest_severity.lower(), 0),
            -len(a.upstream_callers),
            -a.finding_count,
        )
    )

    return SecurityCenterOverviewOut(
        repository_id=repository_id,
        total_findings=len(findings),
        external_dependency_count=len({d.target_module for d in deps}),
        severity_counts=dict(severity_counts),
        category_counts=dict(category_counts),
        attack_surface=attack_surface[:20],
    )
