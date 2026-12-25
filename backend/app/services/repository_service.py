"""Repository management service with strict per-user access isolation."""

import re
from typing import List, Optional, Tuple

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.security import decrypt_token
from app.models.repository import Repository, RepositoryBranch
from app.models.user import GitHubAccount
from app.services.github_service import GitHubService

REPO_INPUT_PATTERN = re.compile(
    r"^(?:https?://github\.com/)?([A-Za-z0-9_.-]+)/([A-Za-z0-9_.-]+?)(?:\.git|/)?$"
)


def parse_repository_identifier(raw: str) -> Tuple[str, str]:
    """Parse 'owner/repo' or 'https://github.com/owner/repo' into (owner, repo)."""
    match = REPO_INPUT_PATTERN.match(raw.strip())
    if not match:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Invalid repository format. Use 'owner/repo' or 'https://github.com/owner/repo'.",
        )
    return match.group(1), match.group(2)


async def get_user_github_token(
    db: AsyncSession, user_id: Optional[int], settings: Settings
) -> Optional[str]:
    """Retrieve and decrypt the authenticated user's GitHub OAuth token, if linked."""
    if user_id is None:
        return None
    result = await db.execute(
        select(GitHubAccount).where(GitHubAccount.user_id == user_id)
    )
    account = result.scalar_one_or_none()
    if account is None:
        return None
    return decrypt_token(account.encrypted_access_token, settings)


async def get_accessible_repository(
    db: AsyncSession, repo_id: int, user_id: Optional[int]
) -> Repository:
    """Fetch a repository only if it is public or owned by the current user."""
    result = await db.execute(select(Repository).where(Repository.id == repo_id))
    repo = result.scalar_one_or_none()
    if repo is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Repository not found.",
        )
    if repo.is_private and repo.owner_user_id != user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied to private repository.",
        )
    return repo


async def list_accessible_repositories(
    db: AsyncSession, user_id: Optional[int]
) -> List[Repository]:
    """List repositories visible to the current user (own repos + public repos)."""
    if user_id is not None:
        stmt = select(Repository).where(
            (Repository.owner_user_id == user_id) | (Repository.is_private.is_(False))
        )
    else:
        stmt = select(Repository).where(Repository.is_private.is_(False))
    result = await db.execute(stmt.order_by(Repository.updated_at.desc()))
    return list(result.scalars().all())


async def connect_repository(
    db: AsyncSession,
    github: GitHubService,
    settings: Settings,
    raw_identifier: str,
    requested_branch: Optional[str],
    user_id: Optional[int],
) -> Repository:
    """Fetch repository metadata and branches from GitHub and persist in database."""
    owner, name = parse_repository_identifier(raw_identifier)
    token = await get_user_github_token(db, user_id, settings)

    meta = await github.get_repository(owner, name, access_token=token)
    is_private = bool(meta.get("private", False))
    if is_private and user_id is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required to connect private repositories.",
        )

    default_branch = meta.get("default_branch") or "main"
    selected_branch = requested_branch or default_branch
    full_name = meta.get("full_name", f"{owner}/{name}")

    # Upsert existing record for same owner_user_id + full_name
    existing_stmt = select(Repository).where(
        Repository.full_name == full_name,
        Repository.owner_user_id == user_id,
    )
    existing = (await db.execute(existing_stmt)).scalar_one_or_none()

    if existing is None:
        repo = Repository(
            owner_user_id=user_id,
            github_repo_id=meta.get("id"),
            owner=meta.get("owner", {}).get("login", owner),
            name=meta.get("name", name),
            full_name=full_name,
            description=meta.get("description"),
            html_url=meta.get("html_url", f"https://github.com/{full_name}"),
            default_branch=default_branch,
            selected_branch=selected_branch,
            primary_language=meta.get("language"),
            is_private=is_private,
            stars_count=meta.get("stargazers_count", 0),
            forks_count=meta.get("forks_count", 0),
            open_issues_count=meta.get("open_issues_count", 0),
            indexing_status="connected",
        )
        db.add(repo)
        await db.flush()
    else:
        repo = existing
        repo.description = meta.get("description")
        repo.default_branch = default_branch
        repo.selected_branch = selected_branch
        repo.primary_language = meta.get("language")
        repo.is_private = is_private
        repo.stars_count = meta.get("stargazers_count", 0)
        repo.forks_count = meta.get("forks_count", 0)
        repo.open_issues_count = meta.get("open_issues_count", 0)

    # Sync branches
    branches_data = await github.list_branches(owner, name, access_token=token)
    existing_branches = (
        await db.execute(
            select(RepositoryBranch).where(RepositoryBranch.repository_id == repo.id)
        )
    ).scalars().all()
    for b in existing_branches:
        await db.delete(b)
    await db.flush()

    for b in branches_data:
        db.add(
            RepositoryBranch(
                repository_id=repo.id,
                name=b["name"],
                commit_sha=b.get("commit", {}).get("sha", ""),
                is_protected=bool(b.get("protected", False)),
            )
        )

    await db.commit()
    await db.refresh(repo)
    return repo
