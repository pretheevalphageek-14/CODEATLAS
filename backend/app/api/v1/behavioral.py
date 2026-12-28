"""Behavioral and Execution Intelligence API endpoints."""

from typing import Optional

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_optional_user_id
from app.database.session import get_db
from app.schemas.behavioral import (
    BehavioralOverviewResponse,
    BehavioralTraceRequest,
    BehavioralTraceResponse,
)
from app.services.behavioral_service import (
    get_behavioral_overview,
    trace_behavioral_path,
)
from app.services.repository_service import get_accessible_repository

router = APIRouter(tags=["Behavioral Intelligence"])


@router.get(
    "/repositories/{repo_id}/behavioral/overview",
    response_model=BehavioralOverviewResponse,
)
async def behavioral_overview(
    repo_id: int,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> BehavioralOverviewResponse:
    """Return static behavioral, concurrency, and execution-flow intelligence."""
    repo = await get_accessible_repository(db, repo_id, user_id)
    return await get_behavioral_overview(db, repo)


@router.post(
    "/repositories/{repo_id}/behavioral/trace",
    response_model=BehavioralTraceResponse,
)
async def behavioral_trace(
    repo_id: int,
    payload: BehavioralTraceRequest,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> BehavioralTraceResponse:
    """Trace upstream callers or downstream execution paths from a KG node."""
    repo = await get_accessible_repository(db, repo_id, user_id)
    return await trace_behavioral_path(
        db=db,
        repo=repo,
        target_key=payload.target_key,
        direction=payload.direction,
        max_depth=payload.max_depth,
    )
