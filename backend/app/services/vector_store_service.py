"""Qdrant vector store service with strict per-repository isolation."""

from typing import Any, Dict, List
from qdrant_client import AsyncQdrantClient
from qdrant_client.models import (
    Distance,
    FieldCondition,
    Filter,
    FilterSelector,
    MatchValue,
    PointStruct,
    VectorParams,
)

from app.core.config import Settings
from app.models.intelligence import CodeChunk


def _client(settings: Settings) -> AsyncQdrantClient:
    return AsyncQdrantClient(url=settings.qdrant_url, timeout=5.0)


async def is_qdrant_reachable(settings: Settings) -> bool:
    """Return True if Qdrant responds to a lightweight collection listing."""
    client = _client(settings)
    try:
        await client.get_collections()
        return True
    except Exception:
        return False
    finally:
        await client.close()


async def ensure_collection(settings: Settings) -> None:
    """Create the repository_code_embeddings collection if it does not exist."""
    client = _client(settings)
    try:
        existing = await client.get_collections()
        names = {c.name for c in existing.collections}
        if settings.qdrant_collection not in names:
            await client.create_collection(
                collection_name=settings.qdrant_collection,
                vectors_config=VectorParams(
                    size=settings.openai_embedding_dim,
                    distance=Distance.COSINE,
                ),
            )
    finally:
        await client.close()


async def upsert_chunk_vectors(
    chunks: List[CodeChunk],
    vectors: List[List[float]],
    settings: Settings,
) -> int:
    """Upsert code chunk embeddings and metadata into Qdrant."""
    if not chunks or not vectors:
        return 0

    await ensure_collection(settings)
    points = [
        PointStruct(
            id=chunk.id,
            vector=vec,
            payload={
                "repository_id": chunk.repository_id,
                "file_id": chunk.file_id,
                "file_path": chunk.file_path,
                "language": chunk.language,
                "chunk_id": chunk.id,
                "symbol_name": chunk.symbol_name,
                "symbol_type": chunk.symbol_type,
                "start_line": chunk.start_line,
                "end_line": chunk.end_line,
            },
        )
        for chunk, vec in zip(chunks, vectors)
    ]

    client = _client(settings)
    try:
        await client.upsert(collection_name=settings.qdrant_collection, points=points)
    finally:
        await client.close()
    return len(points)


async def delete_repository_vectors(repository_id: int, settings: Settings) -> None:
    """Remove all vectors belonging to a specific repository."""
    client = _client(settings)
    try:
        await client.delete(
            collection_name=settings.qdrant_collection,
            points_selector=FilterSelector(
                filter=Filter(
                    must=[
                        FieldCondition(
                            key="repository_id",
                            match=MatchValue(value=repository_id),
                        )
                    ]
                )
            ),
        )
    except Exception:
        pass
    finally:
        await client.close()


async def search_repository_vectors(
    repository_id: int,
    query_vector: List[float],
    top_k: int,
    settings: Settings,
) -> List[Dict[str, Any]]:
    """Semantic search strictly filtered to a single repository_id."""
    client = _client(settings)
    try:
        response = await client.query_points(
            collection_name=settings.qdrant_collection,
            query=query_vector,
            query_filter=Filter(
                must=[
                    FieldCondition(
                        key="repository_id",
                        match=MatchValue(value=repository_id),
                    )
                ]
            ),
            limit=top_k,
            with_payload=True,
        )
        return [
            {
                "chunk_id": int(point.payload["chunk_id"]),
                "score": float(point.score),
            }
            for point in response.points
            if point.payload and "chunk_id" in point.payload
        ]
    finally:
        await client.close()
