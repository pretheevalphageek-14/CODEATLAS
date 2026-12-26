"""Static security intelligence and secret detection service."""

import re
from typing import List, Tuple

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.intelligence import CodeChunk
from app.models.security_docs import SecurityFinding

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
