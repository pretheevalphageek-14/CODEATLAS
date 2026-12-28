"""Pull Request review and GitHub webhook endpoints."""

import json
from typing import List, Optional

from fastapi import APIRouter, Depends, Header, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.security import get_optional_user_id
from app.database.session import get_db
from app.models.analysis import PullRequestReview
from app.schemas.analysis import (
    LocalDiffReviewRequest,
    PullRequestReviewOut,
    PullRequestReviewRequest,
    PullRequestSummaryOut,
    ReviewFindingItem,
)
from app.services.github_service import GitHubService
from app.services.repository_service import (
    get_accessible_repository,
    get_user_github_token,
)
from app.services.review_service import (
    analyze_local_diff,
    analyze_pull_request,
    verify_github_webhook_signature,
)

router = APIRouter(tags=["Code Reviews"])


def _serialize_review(r: PullRequestReview) -> PullRequestReviewOut:
    findings = [
        ReviewFindingItem.model_validate(x)
        for x in json.loads(r.findings_json or "[]")
    ]
    return PullRequestReviewOut(
        id=r.id,
        repository_id=r.repository_id,
        pr_number=r.pr_number,
        pr_title=r.pr_title,
        author_login=r.author_login,
        risk_level=r.risk_level,
        summary=r.summary,
        findings=findings,
        changed_files_count=r.changed_files_count,
        created_at=r.created_at,
    )


@router.get(
    "/repositories/{repo_id}/reviews/pulls",
    response_model=List[PullRequestSummaryOut],
)
async def list_repo_pull_requests(
    repo_id: int,
    state: str = "open",
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> List[PullRequestSummaryOut]:
    """List pull requests from GitHub for a connected repository."""
    repo = await get_accessible_repository(db, repo_id, user_id)
    token = await get_user_github_token(db, user_id, settings)
    github = GitHubService(settings)
    pulls = await github.list_pull_requests(
        repo.owner, repo.name, state=state, access_token=token
    )
    return [
        PullRequestSummaryOut(
            number=p["number"],
            title=p["title"],
            state=p["state"],
            author_login=(p.get("user") or {}).get("login", "unknown"),
            html_url=p["html_url"],
            created_at=p.get("created_at", ""),
        )
        for p in pulls
    ]


@router.post(
    "/repositories/{repo_id}/reviews/analyze",
    response_model=PullRequestReviewOut,
)
async def run_pull_request_review(
    repo_id: int,
    payload: PullRequestReviewRequest,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> PullRequestReviewOut:
    """Analyze a GitHub pull request diff and persist the review report."""
    repo = await get_accessible_repository(db, repo_id, user_id)
    review = await analyze_pull_request(
        db=db,
        repo=repo,
        pr_number=payload.pr_number,
        user_id=user_id,
        settings=settings,
    )
    return _serialize_review(review)


@router.post(
    "/repositories/{repo_id}/reviews/analyze-diff",
    response_model=PullRequestReviewOut,
)
async def run_local_diff_review(
    repo_id: int,
    payload: LocalDiffReviewRequest,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> PullRequestReviewOut:
    """Analyze a local unified diff with Knowledge Graph blast-radius awareness."""
    repo = await get_accessible_repository(db, repo_id, user_id)
    review = await analyze_local_diff(
        db=db,
        repo=repo,
        title=payload.title,
        diff_text=payload.diff_text,
    )
    return _serialize_review(review)


@router.get(
    "/repositories/{repo_id}/reviews",
    response_model=List[PullRequestReviewOut],
)
async def list_stored_reviews(
    repo_id: int,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> List[PullRequestReviewOut]:
    """List stored pull request review reports for a repository."""
    repo = await get_accessible_repository(db, repo_id, user_id)
    rows = (
        await db.execute(
            select(PullRequestReview)
            .where(PullRequestReview.repository_id == repo.id)
            .order_by(PullRequestReview.created_at.desc())
        )
    ).scalars().all()
    return [_serialize_review(r) for r in rows]


@router.post("/webhooks/github")
async def github_webhook(
    request: Request,
    x_hub_signature_256: Optional[str] = Header(default=None),
    x_github_event: str = Header(default="ping"),
    settings: Settings = Depends(get_settings),
) -> dict[str, str]:
    """Receive and verify GitHub webhook events."""
    body = await request.body()
    webhook_secret = getattr(settings, "github_webhook_secret", "")
    if webhook_secret and not verify_github_webhook_signature(
        body, x_hub_signature_256, webhook_secret
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid webhook signature.",
        )
    return {"status": "accepted", "event": x_github_event}
