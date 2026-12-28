"""Asynchronous repository indexing pipeline using unified RepositoryIngestionSession."""

import asyncio
from datetime import datetime, timezone
from typing import Dict, Optional

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.database.session import AsyncSessionLocal
from app.models.intelligence import (
    CodeChunk,
    FileDependency,
    IndexingJob,
    RepositoryFile,
)
from app.models.repository import Repository
from app.services.code_intelligence.ast_parser import parse_source_code
from app.services.ingestion_service import (
    compute_manifest_diff,
    open_ingestion_session,
)

# Track active background indexing tasks for cancellation
_ACTIVE_TASKS: Dict[int, asyncio.Task[None]] = {}


async def run_indexing_pipeline(
    job_id: int,
    repo_id: int,
    user_id: Optional[int],
    settings: Settings,
) -> None:
    """Execute repository ingestion, AST parsing, chunking, and optional vector sync."""
    async with AsyncSessionLocal() as db:
        job = (
            await db.execute(select(IndexingJob).where(IndexingJob.id == job_id))
        ).scalar_one_or_none()
        repo = (
            await db.execute(select(Repository).where(Repository.id == repo_id))
        ).scalar_one_or_none()

        if job is None or repo is None:
            return

        try:
            job.status = "running"
            job.started_at = datetime.now(timezone.utc)
            repo.indexing_status = "indexing"
            await db.commit()

            ingestion = await open_ingestion_session(
                db=db,
                repo=repo,
                branch=job.branch,
                user_id=user_id,
                settings=settings,
            )
            entries = await ingestion.fetch_manifest()

            job.total_files = len(entries)
            await db.commit()

            existing_files = {
                rf.file_path: rf
                for rf in (
                    await db.execute(
                        select(RepositoryFile).where(
                            RepositoryFile.repository_id == repo.id
                        )
                    )
                )
                .scalars()
                .all()
            }

            diff = compute_manifest_diff(existing_files, entries)

            for old_path in diff.removed_paths:
                old_rf = existing_files.pop(old_path, None)
                if old_rf is not None:
                    await db.delete(old_rf)
            await db.commit()

            for entry in entries:
                await db.refresh(job)
                if job.status == "cancelled":
                    repo.indexing_status = "cancelled"
                    job.completed_at = datetime.now(timezone.utc)
                    await db.commit()
                    return

                existing_rf = existing_files.get(entry.path)
                if (
                    job.incremental
                    and existing_rf is not None
                    and existing_rf.blob_sha == entry.blob_sha
                ):
                    job.skipped_files += 1
                    job.processed_files += 1
                    await db.commit()
                    continue

                file_payload = await ingestion.read_file(entry.path)
                content = str(file_payload["content"])
                size_bytes = int(file_payload["size"])  # type: ignore[arg-type]
                parsed = parse_source_code(entry.path, entry.language, content)

                if existing_rf is None:
                    rf = RepositoryFile(
                        repository_id=repo.id,
                        file_path=entry.path,
                        language=entry.language,
                        blob_sha=entry.blob_sha,
                        size_bytes=size_bytes,
                        line_count=parsed.line_count,
                    )
                    db.add(rf)
                    await db.flush()
                else:
                    rf = existing_rf
                    rf.language = entry.language
                    rf.blob_sha = entry.blob_sha
                    rf.size_bytes = size_bytes
                    rf.line_count = parsed.line_count
                    rf.indexed_at = datetime.now(timezone.utc)
                    await db.execute(
                        delete(CodeChunk).where(CodeChunk.file_id == rf.id)
                    )
                    await db.execute(
                        delete(FileDependency).where(
                            FileDependency.source_file_id == rf.id
                        )
                    )

                for chunk in parsed.chunks:
                    db.add(
                        CodeChunk(
                            repository_id=repo.id,
                            file_id=rf.id,
                            file_path=entry.path,
                            language=entry.language,
                            symbol_name=chunk.symbol_name,
                            symbol_type=chunk.symbol_type,
                            start_line=chunk.start_line,
                            end_line=chunk.end_line,
                            content=chunk.content,
                        )
                    )

                for dep in parsed.dependencies:
                    db.add(
                        FileDependency(
                            repository_id=repo.id,
                            source_file_id=rf.id,
                            source_path=entry.path,
                            target_module=dep.target_module,
                            dependency_type=dep.dependency_type,
                            is_internal=dep.is_internal,
                        )
                    )

                job.processed_files += 1
                job.chunks_created += len(parsed.chunks)
                job.dependencies_extracted += len(parsed.dependencies)
                await db.commit()

            job.status = "completed"
            job.completed_at = datetime.now(timezone.utc)
            repo.indexing_status = "indexed"
            await db.commit()

            from app.services.knowledge_graph_service import (
                rebuild_repository_knowledge_graph,
            )

            await rebuild_repository_knowledge_graph(db, repo.id)

            if settings.openai_configured:
                from app.services.embedding_service import (
                    embed_texts,
                    format_chunk_for_embedding,
                )
                from app.services.vector_store_service import (
                    is_qdrant_reachable,
                    upsert_chunk_vectors,
                )

                if await is_qdrant_reachable(settings):
                    all_chunks = (
                        await db.execute(
                            select(CodeChunk).where(CodeChunk.repository_id == repo.id)
                        )
                    ).scalars().all()
                    if all_chunks:
                        texts = [format_chunk_for_embedding(c) for c in all_chunks]
                        vectors = await embed_texts(texts, settings)
                        await upsert_chunk_vectors(list(all_chunks), vectors, settings)

        except asyncio.CancelledError:
            job.status = "cancelled"
            job.completed_at = datetime.now(timezone.utc)
            repo.indexing_status = "cancelled"
            await db.commit()
        except Exception as exc:
            job.status = "failed"
            job.error_message = str(exc)[:500]
            job.completed_at = datetime.now(timezone.utc)
            repo.indexing_status = "failed"
            await db.commit()
        finally:
            _ACTIVE_TASKS.pop(job_id, None)


async def enqueue_indexing_job(
    db: AsyncSession,
    repo: Repository,
    branch: str,
    incremental: bool,
    user_id: Optional[int],
    settings: Settings,
) -> IndexingJob:
    """Create an IndexingJob record and launch it asynchronously."""
    job = IndexingJob(
        repository_id=repo.id,
        branch=branch,
        status="queued",
        incremental=incremental,
    )
    db.add(job)
    await db.commit()
    await db.refresh(job)

    task = asyncio.create_task(
        run_indexing_pipeline(job.id, repo.id, user_id, settings)
    )
    _ACTIVE_TASKS[job.id] = task
    return job


async def cancel_indexing_job(db: AsyncSession, job: IndexingJob) -> IndexingJob:
    """Cancel a queued or running indexing job."""
    if job.status in {"queued", "running"}:
        job.status = "cancelled"
        job.completed_at = datetime.now(timezone.utc)
        await db.commit()
        task = _ACTIVE_TASKS.get(job.id)
        if task is not None and not task.done():
            task.cancel()
    await db.refresh(job)
    return job
