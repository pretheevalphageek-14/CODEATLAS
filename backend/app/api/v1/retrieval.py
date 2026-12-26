"""AI infrastructure status, vector sync, and hybrid retrieval endpoints."""

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.security import get_optional_user_id
from app.database.session import get_db
from app.models.intelligence import CodeChunk
from app.schemas.retrieval import (
    AIStatusResponse,
    EmbeddingSyncResponse,
    RetrievalRequest,
    RetrievalResponse,
)
from app.services.embedding_service import embed_texts, format_chunk_for_embedding
from app.services.repository_service import get_accessible_repository
from app.services.retrieval_service import retrieve_repository_context
from app.services.vector_store_service import (
    is_qdrant_reachable,
    upsert_chunk_vectors,
)

router = APIRouter(tags=["AI Retrieval"])


@router.get("/ai/status", response_model=AIStatusResponse)
async def get_ai_status(
    settings: Settings = Depends(get_settings),
) -> AIStatusResponse:
    """Return real configuration and reachability status for OpenAI and Qdrant."""
    qdrant_ok = await is_qdrant_reachable(settings)
    return AIStatusResponse(
        openai_configured=settings.openai_configured,
        chat_model=settings.openai_chat_model,
        embedding_model=settings.openai_embedding_model,
        embedding_dim=settings.openai_embedding_dim,
        qdrant_url=settings.qdrant_url,
        qdrant_collection=settings.qdrant_collection,
        qdrant_reachable=qdrant_ok,
    )


@router.post(
    "/repositories/{repo_id}/embeddings/sync",
    response_model=EmbeddingSyncResponse,
)
async def sync_repository_embeddings(
    repo_id: int,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> EmbeddingSyncResponse:
    """Generate OpenAI embeddings for indexed chunks and upsert into Qdrant."""
    repo = await get_accessible_repository(db, repo_id, user_id)

    if not settings.openai_configured:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="OPENAI_API_KEY is not configured.",
        )

    if not await is_qdrant_reachable(settings):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Qdrant vector database is unreachable.",
        )

    chunks = (
        await db.execute(select(CodeChunk).where(CodeChunk.repository_id == repo.id))
    ).scalars().all()

    if not chunks:
        return EmbeddingSyncResponse(
            repository_id=repo.id,
            chunks_processed=0,
            collection=settings.qdrant_collection,
            status="skipped",
            detail="No code chunks found. Index the repository first.",
        )

    texts = [format_chunk_for_embedding(c) for c in chunks]
    vectors = await embed_texts(texts, settings)
    upserted = await upsert_chunk_vectors(list(chunks), vectors, settings)

    return EmbeddingSyncResponse(
        repository_id=repo.id,
        chunks_processed=upserted,
        collection=settings.qdrant_collection,
        status="synced",
        detail=f"Synced {upserted} chunk vectors to {settings.qdrant_collection}.",
    )


@router.post(
    "/repositories/{repo_id}/retrieve",
    response_model=RetrievalResponse,
)
async def retrieve_from_repository(
    repo_id: int,
    payload: RetrievalRequest,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> RetrievalResponse:
    """Run hybrid semantic + keyword retrieval with dependency context expansion."""
    repo = await get_accessible_repository(db, repo_id, user_id)
    return await retrieve_repository_context(
        db=db,
        repository_id=repo.id,
        query=payload.query,
        top_k=payload.top_k,
        include_dependencies=payload.include_dependencies,
        settings=settings,
    )
