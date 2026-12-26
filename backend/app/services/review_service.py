"""GitHub Pull Request diff analysis and webhook verification service."""

import hashlib
import hmac
import json
from typing import List, Optional

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.models.analysis import PullRequestReview
from app.models.repository import Repository
from app.schemas.analysis import ReviewFindingItem
from app.services.github_service import GitHubService
from app.services.repository_service import get_user_github_token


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

    findings: List[ReviewFindingItem] = []
    total_additions = 0
    total_deletions = 0

    for f in pr_files:
        filename = f.get("filename", "")
        patch = f.get("patch", "")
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
                    message="Sensitive credential or environment file modified in PR.",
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

    risk_level = "low"
    if any(x.severity == "critical" for x in findings):
        risk_level = "critical"
    elif any(x.severity == "high" for x in findings):
        risk_level = "high"
    elif findings or len(pr_files) > 15:
        risk_level = "medium"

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
