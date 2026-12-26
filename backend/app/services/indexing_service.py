"""Asynchronous repository indexing pipeline with incremental updates and cancellation."""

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
from app.services.code_intelligence.file_filter import detect_language, should_index_file
from app.services.github_service import GitHubService
from app.services.local_project_service import (
    list_local_tree,
    read_local_file,
    validate_local_directory,
)
from app.services.repository_service import get_user_github_token

# Track active background indexing tasks for cancellation
_ACTIVE_TASKS: Dict[int, asyncio.Task[None]] = {}


async def run_indexing_pipeline(
    job_id: int,
    repo_id: int,
    user_id: Optional[int],
    settings: Settings,
) -> None:
    """Execute the Phase 03 indexing pipeline inside a dedicated async DB session."""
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

            is_local = repo.source_type == "local" and bool(repo.local_path)
            local_root = (
                validate_local_directory(repo.local_path) if is_local and repo.local_path else None
            )

            if is_local and local_root is not None:
                exclusions = [x for x in (repo.excluded_dirs or "").split(",") if x]
                tree_entries = list_local_tree(local_root, extra_exclusions=exclusions)
                token = None
                github = None
            else:
                token = await get_user_github_token(db, user_id, settings)
                github = GitHubService(settings)
                tree_data = await github.get_repository_tree(
                    repo.owner, repo.name, job.branch, access_token=token
                )
                tree_entries = tree_data.get("tree", [])

            blobs = [
                item
                for item in tree_entries
                if item.get("type") == "blob"
                and should_index_file(item.get("path", ""), item.get("size"))
            ]

            job.total_files = len(blobs)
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

            current_paths = {b["path"] for b in blobs}
            # Remove deleted files if doing incremental sync
            for old_path, old_rf in list(existing_files.items()):
                if old_path not in current_paths:
                    await db.delete(old_rf)
                    existing_files.pop(old_path, None)
            await db.commit()

            for item in blobs:
                # Check cancellation before each file
                await db.refresh(job)
                if job.status == "cancelled":
                    repo.indexing_status = "cancelled"
                    job.completed_at = datetime.now(timezone.utc)
                    await db.commit()
                    return

                path = item["path"]
                blob_sha = item.get("sha", "")
                language = detect_language(path) or "Unknown"

                existing_rf = existing_files.get(path)
                if job.incremental and existing_rf and existing_rf.blob_sha == blob_sha:
                    job.skipped_files += 1
                    job.processed_files += 1
                    await db.commit()
                    continue

                if is_local and local_root is not None:
                    file_payload = read_local_file(local_root, path)
                else:
                    assert github is not None
                    file_payload = await github.get_file_content(
                        repo.owner, repo.name, path=path, ref=job.branch, access_token=token
                    )
                content = file_payload["content"]
                parsed = parse_source_code(path, language, content)

                if existing_rf is None:
                    rf = RepositoryFile(
                        repository_id=repo.id,
                        file_path=path,
                        language=language,
                        blob_sha=blob_sha,
                        size_bytes=file_payload["size"],
                        line_count=parsed.line_count,
                    )
                    db.add(rf)
                    await db.flush()
                else:
                    rf = existing_rf
                    rf.language = language
                    rf.blob_sha = blob_sha
                    rf.size_bytes = file_payload["size"]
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
                            file_path=path,
                            language=language,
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
                            source_path=path,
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

            # Optional Phase 04 vector sync when OpenAI & Qdrant are configured/reachable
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
