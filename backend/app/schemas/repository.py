"""Pydantic schemas for GitHub repositories, branches, files, and commits."""

from datetime import datetime
from typing import Dict, List, Literal, Optional
from pydantic import BaseModel, Field


class GitHubRemoteRepoOut(BaseModel):
    """Repository item returned from GitHub user repositories listing."""

    github_repo_id: int
    full_name: str
    owner: str
    name: str
    description: Optional[str] = None
    html_url: str
    default_branch: str
    primary_language: Optional[str] = None
    is_private: bool
    stars_count: int = 0
    forks_count: int = 0


class RepositoryConnectRequest(BaseModel):
    """Request to connect a GitHub repository by owner/name or GitHub URL."""

    repository: str = Field(
        ...,
        min_length=3,
        description="Repository in 'owner/repo' format or full GitHub URL",
    )
    branch: Optional[str] = None


class BranchSelectRequest(BaseModel):
    """Request to switch the active branch of a connected repository."""

    branch: str = Field(..., min_length=1)


class ExclusionsUpdateRequest(BaseModel):
    """Request to update excluded directory names for repository ingestion."""

    excluded_dirs: List[str] = Field(default_factory=list)


class BranchOut(BaseModel):
    """Branch metadata."""

    name: str
    commit_sha: str
    is_protected: bool = False


class RepositoryOut(BaseModel):
    """Connected repository record."""

    id: int
    owner: str
    name: str
    full_name: str
    source_type: str = "github"
    local_path: Optional[str] = None
    excluded_dirs: str = ""
    description: Optional[str] = None
    html_url: str
    default_branch: str
    selected_branch: str
    primary_language: Optional[str] = None
    is_private: bool
    stars_count: int
    forks_count: int
    open_issues_count: int
    indexing_status: str
    created_at: datetime
    updated_at: datetime


class FileTreeNode(BaseModel):
    """Single file or directory entry from GitHub Git Trees API."""

    path: str
    name: str
    type: Literal["blob", "tree"]
    size: Optional[int] = None
    sha: str


class FileTreeResponse(BaseModel):
    """Repository file tree for a given branch."""

    repository_id: int
    full_name: str
    branch: str
    truncated: bool = False
    entries: List[FileTreeNode]


class FileContentResponse(BaseModel):
    """Decoded source file content from GitHub."""

    repository_id: int
    path: str
    branch: str
    size: int
    encoding: str
    content: str


class CommitOut(BaseModel):
    """Commit summary from GitHub Commits API."""

    sha: str
    message: str
    author_name: str
    author_login: Optional[str] = None
    committed_at: datetime
    html_url: str


class GitHubIntegrationStatusOut(BaseModel):
    """Advanced GitHub integration & webhook diagnostics for a repository."""

    repository_id: int
    source_type: str
    default_branch: str
    selected_branch: str
    github_token_connected: bool
    webhook_secret_configured: bool
    cached_branches_count: int
    pr_reviews_count: int
    html_url: str


class LanguagesResponse(BaseModel):
    """Programming language byte distribution for a repository."""

    repository_id: int
    languages: Dict[str, int]
