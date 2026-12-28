"""Repository Knowledge Graph API endpoints."""

from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_optional_user_id
from app.database.session import get_db
from app.schemas.knowledge_graph import (
    KGNeighborsResponse,
    KnowledgeGraphResponse,
)
from app.services.knowledge_graph_service import (
    get_node_neighbors,
    query_knowledge_graph,
    rebuild_repository_knowledge_graph,
)
from app.services.repository_service import get_accessible_repository

router = APIRouter(tags=["Knowledge Graph"])


@router.get(
    "/repositories/{repo_id}/knowledge-graph",
    response_model=KnowledgeGraphResponse,
)
async def get_repository_knowledge_graph(
    repo_id: int,
    node_type: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(250, ge=1, le=500),
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> KnowledgeGraphResponse:
    """Query the shared Repository Knowledge Graph."""
    repo = await get_accessible_repository(db, repo_id, user_id)
    return await query_knowledge_graph(
        db, repo.id, node_type=node_type, search=search, limit=limit
    )


@router.get(
    "/repositories/{repo_id}/knowledge-graph/neighbors",
    response_model=KGNeighborsResponse,
)
async def get_knowledge_graph_neighbors(
    repo_id: int,
    node_key: str = Query(..., min_length=1),
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> KGNeighborsResponse:
    """Return incoming and outgoing edges for a Knowledge Graph node."""
    repo = await get_accessible_repository(db, repo_id, user_id)
    return await get_node_neighbors(db, repo.id, node_key)


@router.post(
    "/repositories/{repo_id}/knowledge-graph/rebuild",
    response_model=KnowledgeGraphResponse,
)
async def rebuild_knowledge_graph(
    repo_id: int,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> KnowledgeGraphResponse:
    """Rebuild the Knowledge Graph from indexed repository intelligence."""
    repo = await get_accessible_repository(db, repo_id, user_id)
    return await rebuild_repository_knowledge_graph(db, repo.id)
