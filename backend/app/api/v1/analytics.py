"""Developer analytics endpoints."""

from typing import Optional

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_optional_user_id
from app.database.session import get_db
from app.schemas.security_docs import (
    GlobalAnalyticsOverview,
    RepositoryAnalyticsOut,
    RepositoryCouplingAnalyticsOut,
)
from app.services.analytics_service import (
    compute_coupling_analytics,
    compute_global_analytics,
    compute_repository_analytics,
)
from app.services.repository_service import get_accessible_repository

router = APIRouter(tags=["Analytics"])


@router.get("/analytics/overview", response_model=GlobalAnalyticsOverview)
async def get_global_analytics(
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> GlobalAnalyticsOverview:
    """Return global analytics overview for accessible repositories."""
    return await compute_global_analytics(db, user_id)


@router.get(
    "/repositories/{repo_id}/analytics",
    response_model=RepositoryAnalyticsOut,
)
async def get_repository_analytics(
    repo_id: int,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> RepositoryAnalyticsOut:
    """Return transparent health score and metrics for a repository."""
    repo = await get_accessible_repository(db, repo_id, user_id)
    return await compute_repository_analytics(db, repo.id)


@router.get(
    "/repositories/{repo_id}/analytics/coupling",
    response_model=RepositoryCouplingAnalyticsOut,
)
async def get_repository_coupling_analytics(
    repo_id: int,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> RepositoryCouplingAnalyticsOut:
    """Return Knowledge Graph coupling and technical debt indicators."""
    repo = await get_accessible_repository(db, repo_id, user_id)
    return await compute_coupling_analytics(db, repo.id)
