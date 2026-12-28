"""Code intelligence and repository indexing API endpoints."""

from typing import Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.security import get_optional_user_id
from app.database.session import get_db
from app.models.intelligence import (
    CodeChunk,
    FileDependency,
    IndexingJob,
    RepositoryFile,
)
from app.models.repository import Repository
from app.schemas.indexing import (
    CodeChunkOut,
    FileDependencyOut,
    GlobalIndexingOverview,
    IndexingJobOut,
    ManifestPreviewOut,
    RepositoryIntelligenceSummary,
    StartIndexingRequest,
)
from app.services.indexing_service import cancel_indexing_job, enqueue_indexing_job
from app.services.ingestion_service import (
    compute_manifest_diff,
    open_ingestion_session,
)
from app.services.repository_service import (
    get_accessible_repository,
    list_accessible_repositories,
)

router = APIRouter(tags=["Code Intelligence"])


@router.get("/indexing/overview", response_model=GlobalIndexingOverview)
async def get_global_indexing_overview(
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> GlobalIndexingOverview:
    """Return aggregated indexing stats across all accessible repositories."""
    repos = await list_accessible_repositories(db, user_id)
    repo_ids = [r.id for r in repos]
    if not repo_ids:
        return GlobalIndexingOverview(
            total_indexed_files=0,
            total_chunks=0,
            total_dependencies=0,
            recent_jobs=[],
        )

    files_count = (
        await db.execute(
            select(func.count(RepositoryFile.id)).where(
                RepositoryFile.repository_id.in_(repo_ids)
            )
        )
    ).scalar_one()
    chunks_count = (
        await db.execute(
            select(func.count(CodeChunk.id)).where(
                CodeChunk.repository_id.in_(repo_ids)
            )
        )
    ).scalar_one()
    deps_count = (
        await db.execute(
            select(func.count(FileDependency.id)).where(
                FileDependency.repository_id.in_(repo_ids)
            )
        )
    ).scalar_one()
    jobs = (
        await db.execute(
            select(IndexingJob)
            .where(IndexingJob.repository_id.in_(repo_ids))
            .order_by(IndexingJob.created_at.desc())
            .limit(10)
        )
    ).scalars().all()

    return GlobalIndexingOverview(
        total_indexed_files=files_count,
        total_chunks=chunks_count,
        total_dependencies=deps_count,
        recent_jobs=[IndexingJobOut.model_validate(j, from_attributes=True) for j in jobs],
    )


@router.post(
    "/repositories/{repo_id}/index",
    response_model=IndexingJobOut,
    status_code=status.HTTP_202_ACCEPTED,
)
async def start_repository_indexing(
    repo_id: int,
    payload: Optional[StartIndexingRequest] = None,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> IndexingJobOut:
    """Trigger an asynchronous indexing job for a connected repository."""
    repo = await get_accessible_repository(db, repo_id, user_id)
    req = payload or StartIndexingRequest()
    branch = req.branch or repo.selected_branch
    job = await enqueue_indexing_job(
        db=db,
        repo=repo,
        branch=branch,
        incremental=req.incremental,
        user_id=user_id,
        settings=settings,
    )
    return IndexingJobOut.model_validate(job, from_attributes=True)


@router.get(
    "/repositories/{repo_id}/ingestion/preview",
    response_model=ManifestPreviewOut,
)
async def preview_repository_ingestion(
    repo_id: int,
    branch: Optional[str] = Query(None),
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> ManifestPreviewOut:
    """Preview added, modified, unchanged, and removed files before indexing."""
    repo = await get_accessible_repository(db, repo_id, user_id)
    target_branch = branch or repo.selected_branch
    session = await open_ingestion_session(
        db=db, repo=repo, branch=target_branch, user_id=user_id, settings=settings
    )
    entries = await session.fetch_manifest()
    existing_files = {
        rf.file_path: rf
        for rf in (
            await db.execute(
                select(RepositoryFile).where(RepositoryFile.repository_id == repo.id)
            )
        )
        .scalars()
        .all()
    }
    diff = compute_manifest_diff(existing_files, entries)
    return ManifestPreviewOut(
        repository_id=repo.id,
        branch=target_branch,
        total_indexable=len(entries),
        added=len(diff.added),
        modified=len(diff.modified),
        unchanged=len(diff.unchanged),
        removed=len(diff.removed_paths),
    )


@router.get("/repositories/{repo_id}/indexing/jobs", response_model=List[IndexingJobOut])
async def list_repository_indexing_jobs(
    repo_id: int,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> List[IndexingJobOut]:
    """List indexing jobs for a repository."""
    repo = await get_accessible_repository(db, repo_id, user_id)
    jobs = (
        await db.execute(
            select(IndexingJob)
            .where(IndexingJob.repository_id == repo.id)
            .order_by(IndexingJob.created_at.desc())
            .limit(20)
        )
    ).scalars().all()
    return [IndexingJobOut.model_validate(j, from_attributes=True) for j in jobs]


@router.post(
    "/repositories/{repo_id}/indexing/jobs/{job_id}/cancel",
    response_model=IndexingJobOut,
)
async def cancel_repository_indexing_job(
    repo_id: int,
    job_id: int,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> IndexingJobOut:
    """Cancel an active or queued indexing job."""
    repo = await get_accessible_repository(db, repo_id, user_id)
    job = (
        await db.execute(
            select(IndexingJob).where(
                IndexingJob.id == job_id, IndexingJob.repository_id == repo.id
            )
        )
    ).scalar_one_or_none()
    if job is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Indexing job not found."
        )
    updated = await cancel_indexing_job(db, job)
    return IndexingJobOut.model_validate(updated, from_attributes=True)


@router.get(
    "/repositories/{repo_id}/intelligence",
    response_model=RepositoryIntelligenceSummary,
)
async def get_repository_intelligence(
    repo_id: int,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> RepositoryIntelligenceSummary:
    """Return indexed file, chunk, dependency, and language counts for a repository."""
    repo = await get_accessible_repository(db, repo_id, user_id)

    files = (
        await db.execute(
            select(RepositoryFile).where(RepositoryFile.repository_id == repo.id)
        )
    ).scalars().all()
    lang_counts: Dict[str, int] = {}
    for f in files:
        lang_counts[f.language] = lang_counts.get(f.language, 0) + 1

    chunks_count = (
        await db.execute(
            select(func.count(CodeChunk.id)).where(CodeChunk.repository_id == repo.id)
        )
    ).scalar_one()
    deps_count = (
        await db.execute(
            select(func.count(FileDependency.id)).where(
                FileDependency.repository_id == repo.id
            )
        )
    ).scalar_one()
    latest_job = (
        await db.execute(
            select(IndexingJob)
            .where(IndexingJob.repository_id == repo.id)
            .order_by(IndexingJob.created_at.desc())
            .limit(1)
        )
    ).scalar_one_or_none()

    return RepositoryIntelligenceSummary(
        repository_id=repo.id,
        indexed_files=len(files),
        total_chunks=chunks_count,
        total_dependencies=deps_count,
        languages=lang_counts,
        latest_job=(
            IndexingJobOut.model_validate(latest_job, from_attributes=True)
            if latest_job
            else None
        ),
    )


@router.get("/repositories/{repo_id}/chunks", response_model=List[CodeChunkOut])
async def list_repository_chunks(
    repo_id: int,
    file_path: Optional[str] = Query(None),
    symbol_type: Optional[str] = Query(None),
    limit: int = Query(100, ge=1, le=300),
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> List[CodeChunkOut]:
    """List extracted AST code chunks for a repository."""
    repo = await get_accessible_repository(db, repo_id, user_id)
    stmt = select(CodeChunk).where(CodeChunk.repository_id == repo.id)
    if file_path:
        stmt = stmt.where(CodeChunk.file_path == file_path)
    if symbol_type:
        stmt = stmt.where(CodeChunk.symbol_type == symbol_type)
    rows = (
        await db.execute(stmt.order_by(CodeChunk.file_path, CodeChunk.start_line).limit(limit))
    ).scalars().all()
    return [CodeChunkOut.model_validate(c, from_attributes=True) for c in rows]


@router.get(
    "/repositories/{repo_id}/dependencies", response_model=List[FileDependencyOut]
)
async def list_repository_dependencies(
    repo_id: int,
    source_path: Optional[str] = Query(None),
    limit: int = Query(200, ge=1, le=500),
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> List[FileDependencyOut]:
    """List extracted import/module dependencies for a repository."""
    repo = await get_accessible_repository(db, repo_id, user_id)
    stmt = select(FileDependency).where(FileDependency.repository_id == repo.id)
    if source_path:
        stmt = stmt.where(FileDependency.source_path == source_path)
    rows = (
        await db.execute(stmt.order_by(FileDependency.source_path).limit(limit))
    ).scalars().all()
    return [FileDependencyOut.model_validate(d, from_attributes=True) for d in rows]
