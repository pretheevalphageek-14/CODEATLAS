"""Repository management, branch, file explorer, and commit history endpoints."""

from datetime import datetime
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.security import get_optional_user_id, require_user_id
from app.database.session import get_db
from app.models.analysis import PullRequestReview
from app.models.repository import RepositoryBranch
from app.schemas.repository import (
    BranchOut,
    BranchSelectRequest,
    CommitOut,
    ExclusionsUpdateRequest,
    FileContentResponse,
    FileTreeNode,
    FileTreeResponse,
    GitHubIntegrationStatusOut,
    GitHubRemoteRepoOut,
    LanguagesResponse,
    RepositoryConnectRequest,
    RepositoryOut,
)
from app.services.github_service import GitHubService
from app.services.local_project_service import (
    compute_local_languages,
    list_local_tree,
    read_local_file,
    validate_local_directory,
)
from app.services.repository_service import (
    connect_repository,
    get_accessible_repository,
    get_user_github_token,
    list_accessible_repositories,
)

router = APIRouter(prefix="/repositories", tags=["Repositories"])


@router.get("", response_model=List[RepositoryOut])
async def list_repositories(
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> List[RepositoryOut]:
    """List connected repositories accessible to the current user."""
    repos = await list_accessible_repositories(db, user_id)
    return [RepositoryOut.model_validate(r, from_attributes=True) for r in repos]


@router.get("/github", response_model=List[GitHubRemoteRepoOut])
async def list_github_remote_repositories(
    page: int = Query(1, ge=1),
    per_page: int = Query(30, ge=1, le=100),
    user_id: int = Depends(require_user_id),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> List[GitHubRemoteRepoOut]:
    """List repositories from the authenticated user's GitHub account."""
    token = await get_user_github_token(db, user_id, settings)
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="No linked GitHub account found.",
        )
    github = GitHubService(settings)
    items = await github.list_user_repositories(token, page=page, per_page=per_page)
    return [
        GitHubRemoteRepoOut(
            github_repo_id=item["id"],
            full_name=item["full_name"],
            owner=item["owner"]["login"],
            name=item["name"],
            description=item.get("description"),
            html_url=item["html_url"],
            default_branch=item.get("default_branch", "main"),
            primary_language=item.get("language"),
            is_private=bool(item.get("private", False)),
            stars_count=item.get("stargazers_count", 0),
            forks_count=item.get("forks_count", 0),
        )
        for item in items
    ]


@router.post("", response_model=RepositoryOut, status_code=status.HTTP_201_CREATED)
async def add_repository(
    payload: RepositoryConnectRequest,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> RepositoryOut:
    """Connect a GitHub repository by 'owner/repo' or URL and sync branches."""
    github = GitHubService(settings)
    repo = await connect_repository(
        db=db,
        github=github,
        settings=settings,
        raw_identifier=payload.repository,
        requested_branch=payload.branch,
        user_id=user_id,
    )
    return RepositoryOut.model_validate(repo, from_attributes=True)


@router.get("/{repo_id}", response_model=RepositoryOut)
async def get_repository_detail(
    repo_id: int,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> RepositoryOut:
    """Get details for a connected repository."""
    repo = await get_accessible_repository(db, repo_id, user_id)
    return RepositoryOut.model_validate(repo, from_attributes=True)


@router.delete("/{repo_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_repository(
    repo_id: int,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> None:
    """Remove a connected repository."""
    repo = await get_accessible_repository(db, repo_id, user_id)
    if repo.owner_user_id is not None and repo.owner_user_id != user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the repository owner can remove it.",
        )
    await db.delete(repo)
    await db.commit()


@router.get("/{repo_id}/branches", response_model=List[BranchOut])
async def get_repository_branches(
    repo_id: int,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> List[BranchOut]:
    """List cached branches for a connected repository."""
    repo = await get_accessible_repository(db, repo_id, user_id)
    rows = (
        await db.execute(
            select(RepositoryBranch).where(RepositoryBranch.repository_id == repo.id)
        )
    ).scalars().all()
    return [BranchOut.model_validate(b, from_attributes=True) for b in rows]


@router.patch("/{repo_id}/branch", response_model=RepositoryOut)
async def select_repository_branch(
    repo_id: int,
    payload: BranchSelectRequest,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> RepositoryOut:
    """Switch the active branch for a connected repository."""
    repo = await get_accessible_repository(db, repo_id, user_id)
    repo.selected_branch = payload.branch.strip()
    await db.commit()
    await db.refresh(repo)
    return RepositoryOut.model_validate(repo, from_attributes=True)


@router.patch("/{repo_id}/exclusions", response_model=RepositoryOut)
async def update_repository_exclusions(
    repo_id: int,
    payload: ExclusionsUpdateRequest,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> RepositoryOut:
    """Update excluded directory names used during repository ingestion."""
    repo = await get_accessible_repository(db, repo_id, user_id)
    cleaned = [d.strip() for d in payload.excluded_dirs if d.strip()]
    repo.excluded_dirs = ",".join(dict.fromkeys(cleaned))
    await db.commit()
    await db.refresh(repo)
    return RepositoryOut.model_validate(repo, from_attributes=True)


@router.get("/{repo_id}/tree", response_model=FileTreeResponse)
async def get_repository_file_tree(
    repo_id: int,
    branch: Optional[str] = Query(None),
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> FileTreeResponse:
    """Fetch recursive file & folder tree for a repository branch."""
    repo = await get_accessible_repository(db, repo_id, user_id)
    target_branch = branch or repo.selected_branch
    if repo.source_type == "local" and repo.local_path:
        root = validate_local_directory(repo.local_path)
        exclusions = [x for x in (repo.excluded_dirs or "").split(",") if x]
        raw_entries = list_local_tree(root, extra_exclusions=exclusions)
        return FileTreeResponse(
            repository_id=repo.id,
            full_name=repo.full_name,
            branch=target_branch,
            truncated=len(raw_entries) >= 5000,
            entries=[FileTreeNode(**item) for item in raw_entries],
        )

    token = await get_user_github_token(db, user_id, settings)
    github = GitHubService(settings)
    tree_data = await github.get_repository_tree(
        repo.owner, repo.name, target_branch, access_token=token
    )

    entries: List[FileTreeNode] = []
    for item in tree_data.get("tree", []):
        node_type = item.get("type")
        if node_type not in {"blob", "tree"}:
            continue
        path = item.get("path", "")
        entries.append(
            FileTreeNode(
                path=path,
                name=path.split("/")[-1],
                type=node_type,
                size=item.get("size"),
                sha=item.get("sha", ""),
            )
        )

    return FileTreeResponse(
        repository_id=repo.id,
        full_name=repo.full_name,
        branch=target_branch,
        truncated=bool(tree_data.get("truncated", False)),
        entries=entries,
    )


@router.get("/{repo_id}/file", response_model=FileContentResponse)
async def get_repository_file(
    repo_id: int,
    path: str = Query(..., min_length=1),
    branch: Optional[str] = Query(None),
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> FileContentResponse:
    """Fetch decoded source file content from GitHub."""
    repo = await get_accessible_repository(db, repo_id, user_id)
    target_branch = branch or repo.selected_branch
    if repo.source_type == "local" and repo.local_path:
        root = validate_local_directory(repo.local_path)
        data = read_local_file(root, path)
        return FileContentResponse(
            repository_id=repo.id,
            path=data["path"],
            branch=target_branch,
            size=data["size"],
            encoding=data["encoding"],
            content=data["content"],
        )

    token = await get_user_github_token(db, user_id, settings)
    github = GitHubService(settings)
    data = await github.get_file_content(
        repo.owner, repo.name, path=path, ref=target_branch, access_token=token
    )
    return FileContentResponse(
        repository_id=repo.id,
        path=data["path"],
        branch=target_branch,
        size=data["size"],
        encoding=data["encoding"],
        content=data["content"],
    )


@router.get("/{repo_id}/commits", response_model=List[CommitOut])
async def get_repository_commits(
    repo_id: int,
    branch: Optional[str] = Query(None),
    limit: int = Query(15, ge=1, le=50),
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> List[CommitOut]:
    """Fetch recent commit history for a repository branch."""
    repo = await get_accessible_repository(db, repo_id, user_id)
    target_branch = branch or repo.selected_branch
    if repo.source_type == "local":
        return []
    token = await get_user_github_token(db, user_id, settings)
    github = GitHubService(settings)
    commits = await github.list_commits(
        repo.owner, repo.name, branch=target_branch, access_token=token, limit=limit
    )

    result: List[CommitOut] = []
    for c in commits:
        commit_info = c.get("commit", {})
        author_info = commit_info.get("author", {})
        gh_author = c.get("author") or {}
        raw_date = author_info.get("date")
        committed_at = (
            datetime.fromisoformat(raw_date.replace("Z", "+00:00"))
            if raw_date
            else datetime.now()
        )
        result.append(
            CommitOut(
                sha=c.get("sha", ""),
                message=commit_info.get("message", "").splitlines()[0],
                author_name=author_info.get("name", "Unknown"),
                author_login=gh_author.get("login"),
                committed_at=committed_at,
                html_url=c.get("html_url", ""),
            )
        )
    return result


@router.get("/{repo_id}/languages", response_model=LanguagesResponse)
async def get_repository_languages(
    repo_id: int,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> LanguagesResponse:
    """Fetch programming language distribution for a repository."""
    repo = await get_accessible_repository(db, repo_id, user_id)
    if repo.source_type == "local" and repo.local_path:
        root = validate_local_directory(repo.local_path)
        return LanguagesResponse(
            repository_id=repo.id, languages=compute_local_languages(root)
        )
    token = await get_user_github_token(db, user_id, settings)
    github = GitHubService(settings)
    languages = await github.get_languages(repo.owner, repo.name, access_token=token)
    return LanguagesResponse(repository_id=repo.id, languages=languages)


@router.get("/{repo_id}/github/status", response_model=GitHubIntegrationStatusOut)
async def get_github_integration_status(
    repo_id: int,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> GitHubIntegrationStatusOut:
    """Return GitHub connection, webhook readiness, and branch/PR sync counts."""
    repo = await get_accessible_repository(db, repo_id, user_id)
    token = await get_user_github_token(db, user_id, settings)
    branches_count = len(
        (
            await db.execute(
                select(RepositoryBranch.id).where(
                    RepositoryBranch.repository_id == repo.id
                )
            )
        )
        .scalars()
        .all()
    )
    reviews_count = len(
        (
            await db.execute(
                select(PullRequestReview.id).where(
                    PullRequestReview.repository_id == repo.id
                )
            )
        )
        .scalars()
        .all()
    )
    return GitHubIntegrationStatusOut(
        repository_id=repo.id,
        source_type=repo.source_type,
        default_branch=repo.default_branch,
        selected_branch=repo.selected_branch,
        github_token_connected=bool(token),
        webhook_secret_configured=bool(settings.github_webhook_secret),
        cached_branches_count=branches_count,
        pr_reviews_count=reviews_count,
        html_url=repo.html_url,
    )


@router.post("/{repo_id}/github/sync-branches", response_model=List[BranchOut])
async def sync_github_branches(
    repo_id: int,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> List[BranchOut]:
    """Refresh cached branches from GitHub for a GitHub-backed repository."""
    repo = await get_accessible_repository(db, repo_id, user_id)
    if repo.source_type == "github":
        token = await get_user_github_token(db, user_id, settings)
        github = GitHubService(settings)
        remote_branches = await github.list_branches(
            repo.owner, repo.name, access_token=token
        )
        existing = {
            b.name: b
            for b in (
                await db.execute(
                    select(RepositoryBranch).where(
                        RepositoryBranch.repository_id == repo.id
                    )
                )
            )
            .scalars()
            .all()
        }
        for rb in remote_branches:
            bname = rb.get("name", "")
            sha = (rb.get("commit") or {}).get("sha", "")
            if not bname:
                continue
            if bname in existing:
                existing[bname].commit_sha = sha
                existing[bname].is_protected = bool(rb.get("protected", False))
            else:
                db.add(
                    RepositoryBranch(
                        repository_id=repo.id,
                        name=bname,
                        commit_sha=sha,
                        is_protected=bool(rb.get("protected", False)),
                    )
                )
        await db.commit()

    rows = (
        await db.execute(
            select(RepositoryBranch).where(RepositoryBranch.repository_id == repo.id)
        )
    ).scalars().all()
    return [BranchOut.model_validate(b, from_attributes=True) for b in rows]
