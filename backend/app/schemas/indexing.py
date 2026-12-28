"""Pydantic schemas for code intelligence and indexing jobs."""

from datetime import datetime
from typing import Dict, List, Optional
from pydantic import BaseModel


class StartIndexingRequest(BaseModel):
    """Request to start or re-run repository indexing."""

    branch: Optional[str] = None
    incremental: bool = True


class IndexingJobOut(BaseModel):
    """Indexing job progress and summary."""

    id: int
    repository_id: int
    branch: str
    status: str
    incremental: bool
    total_files: int
    processed_files: int
    skipped_files: int
    chunks_created: int
    dependencies_extracted: int
    error_message: Optional[str] = None
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    created_at: datetime


class CodeChunkOut(BaseModel):
    """Semantic code chunk metadata and snippet."""

    id: int
    file_path: str
    language: str
    symbol_name: str
    symbol_type: str
    start_line: int
    end_line: int
    content: str


class FileDependencyOut(BaseModel):
    """Extracted file dependency edge."""

    id: int
    source_path: str
    target_module: str
    dependency_type: str
    is_internal: bool
    resolved_path: Optional[str] = None


class RepositoryIntelligenceSummary(BaseModel):
    """Aggregated code intelligence metrics for a repository."""

    repository_id: int
    indexed_files: int
    total_chunks: int
    total_dependencies: int
    languages: Dict[str, int]
    latest_job: Optional[IndexingJobOut] = None


class GlobalIndexingOverview(BaseModel):
    """Global indexing summary across all accessible repositories."""

    total_indexed_files: int
    total_chunks: int
    total_dependencies: int
    recent_jobs: List[IndexingJobOut]


class ManifestPreviewOut(BaseModel):
    """Preview of incremental ingestion changes against currently indexed files."""

    repository_id: int
    branch: str
    total_indexable: int
    added: int
    modified: int
    unchanged: int
    removed: int
