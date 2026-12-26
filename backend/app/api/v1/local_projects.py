"""Local desktop project management endpoints."""

from typing import List, Optional

from fastapi import APIRouter, Depends, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_optional_user_id
from app.database.session import get_db
from app.models.repository import Repository, RepositoryBranch
from app.schemas.repository import RepositoryOut
from app.services.local_project_service import (
    compute_local_languages,
    detect_git_metadata,
    validate_local_directory,
)
from app.services.repository_service import list_accessible_repositories

router = APIRouter(prefix="/local-projects", tags=["Local Projects"])


class OpenLocalProjectRequest(BaseModel):
    """Request to open and register a local project directory."""

    path: str = Field(..., min_length=1)
    excluded_dirs: List[str] = Field(default_factory=list)


@router.post("/open", response_model=RepositoryOut, status_code=status.HTTP_201_CREATED)
async def open_local_project(
    payload: OpenLocalProjectRequest,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> RepositoryOut:
    """Validate a local project folder, inspect Git metadata, and persist it."""
    root = validate_local_directory(payload.path)
    branch, remote_url = detect_git_metadata(root)
    langs = compute_local_languages(root)
    primary_lang = max(langs, key=lambda k: langs[k]) if langs else None

    full_name = f"local/{root.name}"
    existing = (
        await db.execute(
            select(Repository).where(
                Repository.local_path == str(root),
                Repository.source_type == "local",
            )
        )
    ).scalar_one_or_none()

    exclusions_str = ",".join(x.strip() for x in payload.excluded_dirs if x.strip())

    if existing is None:
        repo = Repository(
            owner_user_id=user_id,
            owner="local",
            name=root.name,
            full_name=full_name,
            source_type="local",
            local_path=str(root),
            excluded_dirs=exclusions_str,
            description=f"Local project at {root}",
            html_url=remote_url or f"file://{root.as_posix()}",
            default_branch=branch,
            selected_branch=branch,
            primary_language=primary_lang,
            is_private=False,
            indexing_status="connected",
        )
        db.add(repo)
        await db.flush()
        db.add(
            RepositoryBranch(
                repository_id=repo.id,
                name=branch,
                commit_sha="local",
                is_protected=False,
            )
        )
    else:
        repo = existing
        repo.default_branch = branch
        repo.selected_branch = branch
        repo.primary_language = primary_lang
        if exclusions_str:
            repo.excluded_dirs = exclusions_str

    await db.commit()
    await db.refresh(repo)
    return RepositoryOut.model_validate(repo, from_attributes=True)


@router.get("/recent", response_model=List[RepositoryOut])
async def list_recent_projects(
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> List[RepositoryOut]:
    """Return recently opened local and GitHub projects."""
    repos = await list_accessible_repositories(db, user_id)
    return [RepositoryOut.model_validate(r, from_attributes=True) for r in repos[:12]]
