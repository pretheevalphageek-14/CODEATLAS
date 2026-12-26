"""Centralized OpenAI embedding generation service."""

from typing import List
from fastapi import HTTPException, status
from openai import AsyncOpenAI

from app.core.config import Settings
from app.models.intelligence import CodeChunk

MAX_EMBED_CHARS = 24000
EMBED_BATCH_SIZE = 64


def format_chunk_for_embedding(chunk: CodeChunk) -> str:
    """Build a structured text representation of a code chunk for embedding."""
    header = (
        f"File: {chunk.file_path}\n"
        f"Language: {chunk.language}\n"
        f"Symbol: {chunk.symbol_type} {chunk.symbol_name} "
        f"(lines {chunk.start_line}-{chunk.end_line})\n"
    )
    body = chunk.content[:MAX_EMBED_CHARS]
    return f"{header}\n{body}"


async def embed_texts(texts: List[str], settings: Settings) -> List[List[float]]:
    """Generate vector embeddings for a list of texts using OpenAI."""
    if not settings.openai_configured:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="OPENAI_API_KEY is not configured.",
        )
    if not texts:
        return []

    client = AsyncOpenAI(api_key=settings.openai_api_key)
    vectors: List[List[float]] = []

    for i in range(0, len(texts), EMBED_BATCH_SIZE):
        batch = [t[:MAX_EMBED_CHARS] for t in texts[i : i + EMBED_BATCH_SIZE]]
        response = await client.embeddings.create(
            model=settings.openai_embedding_model,
            input=batch,
        )
        # Preserve ordering by index
        sorted_data = sorted(response.data, key=lambda item: item.index)
        vectors.extend(item.embedding for item in sorted_data)

    return vectors
