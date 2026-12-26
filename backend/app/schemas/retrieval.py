"""Pydantic schemas for AI infrastructure, vector sync, and hybrid retrieval."""

from typing import List, Literal, Optional
from pydantic import BaseModel, Field


class AIStatusResponse(BaseModel):
    """Configuration and readiness status for AI & vector infrastructure."""

    openai_configured: bool
    chat_model: str
    embedding_model: str
    embedding_dim: int
    qdrant_url: str
    qdrant_collection: str
    qdrant_reachable: bool


class EmbeddingSyncResponse(BaseModel):
    """Result of syncing repository code chunks to Qdrant."""

    repository_id: int
    chunks_processed: int
    collection: str
    status: Literal["synced", "skipped"]
    detail: str


class RetrievalRequest(BaseModel):
    """Hybrid retrieval query against an indexed repository."""

    query: str = Field(..., min_length=2, max_length=1000)
    top_k: int = Field(default=8, ge=1, le=25)
    include_dependencies: bool = True


class RetrievedChunk(BaseModel):
    """Ranked source-code evidence chunk with hybrid score and provenance."""

    chunk_id: int
    file_path: str
    language: str
    symbol_name: str
    symbol_type: str
    start_line: int
    end_line: int
    content: str
    score: float
    retrieval_source: Literal["semantic", "keyword", "hybrid", "dependency"]


class RetrievalResponse(BaseModel):
    """Hybrid retrieval output including ranked chunks and constructed context."""

    repository_id: int
    query: str
    mode: Literal["hybrid", "keyword_only"]
    results: List[RetrievedChunk]
    context_text: str
