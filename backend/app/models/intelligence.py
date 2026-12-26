"""Phase 03 ORM models for indexed files, semantic code chunks, dependencies, and indexing jobs."""

from datetime import datetime, timezone
from typing import Optional
from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column
from app.database.session import Base


class RepositoryFile(Base):
    """Indexed source file metadata for a repository."""

    __tablename__ = "repository_files"
    __table_args__ = (
        UniqueConstraint("repository_id", "file_path", name="uq_repo_file_path"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    repository_id: Mapped[int] = mapped_column(
        ForeignKey("repositories.id", ondelete="CASCADE"), index=True
    )
    file_path: Mapped[str] = mapped_column(String(1000), index=True)
    language: Mapped[str] = mapped_column(String(64), index=True)
    blob_sha: Mapped[str] = mapped_column(String(64))
    size_bytes: Mapped[int] = mapped_column(Integer, default=0)
    line_count: Mapped[int] = mapped_column(Integer, default=0)
    indexed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )


class CodeChunk(Base):
    """AST-derived semantic code chunk preserving symbol and line boundaries."""

    __tablename__ = "code_chunks"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    repository_id: Mapped[int] = mapped_column(
        ForeignKey("repositories.id", ondelete="CASCADE"), index=True
    )
    file_id: Mapped[int] = mapped_column(
        ForeignKey("repository_files.id", ondelete="CASCADE"), index=True
    )
    file_path: Mapped[str] = mapped_column(String(1000), index=True)
    language: Mapped[str] = mapped_column(String(64))
    symbol_name: Mapped[str] = mapped_column(String(255), index=True)
    symbol_type: Mapped[str] = mapped_column(String(50))
    start_line: Mapped[int] = mapped_column(Integer)
    end_line: Mapped[int] = mapped_column(Integer)
    content: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )


class FileDependency(Base):
    """Extracted import/module dependency edge from a source file."""

    __tablename__ = "file_dependencies"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    repository_id: Mapped[int] = mapped_column(
        ForeignKey("repositories.id", ondelete="CASCADE"), index=True
    )
    source_file_id: Mapped[int] = mapped_column(
        ForeignKey("repository_files.id", ondelete="CASCADE"), index=True
    )
    source_path: Mapped[str] = mapped_column(String(1000), index=True)
    target_module: Mapped[str] = mapped_column(String(500), index=True)
    dependency_type: Mapped[str] = mapped_column(String(50))
    is_internal: Mapped[bool] = mapped_column(Boolean, default=False)
    resolved_path: Mapped[Optional[str]] = mapped_column(String(1000), nullable=True)


class IndexingJob(Base):
    """Asynchronous repository indexing job with progress and cancellation support."""

    __tablename__ = "indexing_jobs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    repository_id: Mapped[int] = mapped_column(
        ForeignKey("repositories.id", ondelete="CASCADE"), index=True
    )
    branch: Mapped[str] = mapped_column(String(150))
    status: Mapped[str] = mapped_column(String(32), default="queued", index=True)
    incremental: Mapped[bool] = mapped_column(Boolean, default=True)
    total_files: Mapped[int] = mapped_column(Integer, default=0)
    processed_files: Mapped[int] = mapped_column(Integer, default=0)
    skipped_files: Mapped[int] = mapped_column(Integer, default=0)
    chunks_created: Mapped[int] = mapped_column(Integer, default=0)
    dependencies_extracted: Mapped[int] = mapped_column(Integer, default=0)
    error_message: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    started_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    completed_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )
