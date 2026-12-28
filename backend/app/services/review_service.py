"""GitHub Pull Request & local diff analysis with Knowledge Graph blast-radius awareness."""

import hashlib
import hmac
import json
import re
from typing import Dict, List, Optional, Tuple

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.models.analysis import PullRequestReview
from app.models.knowledge_graph import KGEdge
from app.models.repository import Repository
from app.schemas.analysis import ReviewFindingItem
from app.services.github_service import GitHubService
from app.services.repository_service import get_user_github_token

DIFF_FILE_RE = re.compile(r"^(?:diff --git a/.+ b/|^\+\+\+ b/)(.+)$", re.MULTILINE)


def verify_github_webhook_signature(
    payload_body: bytes, signature_header: Optional[str], secret: str
) -> bool:
    """Verify GitHub X-Hub-Signature-256 HMAC header."""
    if not secret or not signature_header or not signature_header.startswith("sha256="):
        return False
    expected = (
        "sha256="
        + hmac.new(secret.encode("utf-8"), payload_body, hashlib.sha256).hexdigest()
    )
    return hmac.compare_digest(expected, signature_header)


async def _inspect_files_with_kg(
    db: AsyncSession,
    repo_id: int,
    files_info: List[Dict[str, object]],
) -> Tuple[List[ReviewFindingItem], int, int]:
    """Inspect changed file patches and check Knowledge Graph dependents."""
    findings: List[ReviewFindingItem] = []
    total_additions = 0
    total_deletions = 0

    kg_edges = (
        await db.execute(select(KGEdge).where(KGEdge.repository_id == repo_id))
    ).scalars().all()

    for f in files_info:
        filename = str(f.get("filename", ""))
        patch = str(f.get("patch", ""))
        additions = int(f.get("additions", 0))
        deletions = int(f.get("deletions", 0))
        total_additions += additions
        total_deletions += deletions

        if filename.endswith((".env", ".pem", ".key")):
            findings.append(
                ReviewFindingItem(
                    file_path=filename,
                    severity="critical",
                    category="security",
                    message="Sensitive credential or environment file modified in diff.",
                )
            )
        if additions > 300:
            findings.append(
                ReviewFindingItem(
                    file_path=filename,
                    severity="medium",
                    category="regression_risk",
                    message=f"Large diff (+{additions} lines) increases review and regression risk.",
                )
            )
        if "eval(" in patch or "dangerouslySetInnerHTML" in patch:
            findings.append(
                ReviewFindingItem(
                    file_path=filename,
                    severity="high",
                    category="security",
                    message="Potentially unsafe dynamic evaluation or HTML injection pattern in patch.",
                )
            )
        if "except:" in patch:
            findings.append(
                ReviewFindingItem(
                    file_path=filename,
                    severity="medium",
                    category="code_quality",
                    message="Bare `except:` introduced in Python diff.",
                )
            )

        target_key = f"file:{filename}"
        dependents = sorted(
            {
                e.source_key.removeprefix("file:")
                for e in kg_edges
                if e.target_key == target_key and e.source_key != target_key
            }
        )
        if len(dependents) >= 2:
            findings.append(
                ReviewFindingItem(
                    file_path=filename,
                    severity="medium",
                    category="regression_risk",
                    message=(
                        f"Knowledge Graph blast radius: {len(dependents)} dependent(s) "
                        f"reference `{filename}` ({', '.join(dependents[:4])})."
                    ),
                )
            )

    return findings, total_additions, total_deletions


def _compute_risk_level(findings: List[ReviewFindingItem], file_count: int) -> str:
    if any(x.severity == "critical" for x in findings):
        return "critical"
    if any(x.severity == "high" for x in findings):
        return "high"
    if findings or file_count > 15:
        return "medium"
    return "low"


async def analyze_pull_request(
    db: AsyncSession,
    repo: Repository,
    pr_number: int,
    user_id: Optional[int],
    settings: Settings,
) -> PullRequestReview:
    """Retrieve PR diff from GitHub and generate regression/quality/security review."""
    token = await get_user_github_token(db, user_id, settings)
    github = GitHubService(settings)

    pr_meta = await github.get_pull_request(
        repo.owner, repo.name, pr_number, access_token=token
    )
    pr_files = await github.list_pull_request_files(
        repo.owner, repo.name, pr_number, access_token=token
    )

    findings, total_additions, total_deletions = await _inspect_files_with_kg(
        db, repo.id, pr_files
    )
    risk_level = _compute_risk_level(findings, len(pr_files))

    summary = (
        f"Analyzed PR #{pr_number} ({len(pr_files)} changed files, "
        f"+{total_additions}/-{total_deletions} lines). "
        f"Detected {len(findings)} review finding(s) with overall risk `{risk_level}`."
    )

    review = PullRequestReview(
        repository_id=repo.id,
        pr_number=pr_number,
        pr_title=pr_meta.get("title", f"PR #{pr_number}"),
        author_login=(pr_meta.get("user") or {}).get("login", "unknown"),
        risk_level=risk_level,
        summary=summary,
        findings_json=json.dumps([item.model_dump() for item in findings]),
        changed_files_count=len(pr_files),
    )
    db.add(review)
    await db.commit()
    await db.refresh(review)
    return review


async def analyze_local_diff(
    db: AsyncSession,
    repo: Repository,
    title: str,
    diff_text: str,
) -> PullRequestReview:
    """Parse a unified git diff locally and run KG-aware code review."""
    files_info: List[Dict[str, object]] = []
    current_file = "unknown"
    current_lines: List[str] = []
    additions = 0
    deletions = 0

    for line in diff_text.splitlines():
        if line.startswith("+++ b/"):
            if current_lines and current_file != "unknown":
                files_info.append(
                    {
                        "filename": current_file,
                        "patch": "\n".join(current_lines),
                        "additions": additions,
                        "deletions": deletions,
                    }
                )
            current_file = line[6:].strip()
            current_lines = []
            additions = 0
            deletions = 0
        elif line.startswith("+") and not line.startswith("+++"):
            additions += 1
            current_lines.append(line)
        elif line.startswith("-") and not line.startswith("---"):
            deletions += 1
            current_lines.append(line)
        else:
            current_lines.append(line)

    if current_lines or current_file != "unknown":
        files_info.append(
            {
                "filename": current_file,
                "patch": "\n".join(current_lines),
                "additions": additions,
                "deletions": deletions,
            }
        )

    findings, total_add, total_del = await _inspect_files_with_kg(
        db, repo.id, files_info
    )
    risk_level = _compute_risk_level(findings, len(files_info))
    summary = (
        f"Analyzed local diff `{title}` ({len(files_info)} file(s), "
        f"+{total_add}/-{total_del} lines). Detected {len(findings)} finding(s) "
        f"with overall risk `{risk_level}`."
    )

    review = PullRequestReview(
        repository_id=repo.id,
        pr_number=0,
        pr_title=title,
        author_login="local",
        risk_level=risk_level,
        summary=summary,
        findings_json=json.dumps([item.model_dump() for item in findings]),
        changed_files_count=len(files_info),
    )
    db.add(review)
    await db.commit()
    await db.refresh(review)
    return review
