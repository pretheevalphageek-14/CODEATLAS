"""Architecture Mapper API endpoints."""

from typing import Optional

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_optional_user_id
from app.database.session import get_db
from app.schemas.architecture import ArchitectureGraphResponse
from app.services.architecture_service import build_architecture_graph
from app.services.repository_service import get_accessible_repository

router = APIRouter(tags=["Architecture"])


@router.get(
    "/repositories/{repo_id}/architecture",
    response_model=ArchitectureGraphResponse,
)
async def get_repository_architecture(
    repo_id: int,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> ArchitectureGraphResponse:
    """Return dependency graph nodes, edges, and circular dependencies."""
    repo = await get_accessible_repository(db, repo_id, user_id)
    return await build_architecture_graph(db, repo.id)
