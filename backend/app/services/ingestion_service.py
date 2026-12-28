"""Unified Repository Ingestion Engine for GitHub and Local Projects."""

import asyncio
from dataclasses import dataclass
from pathlib import Path, PurePosixPath
from typing import Dict, List, Optional, Set

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.models.intelligence import RepositoryFile
from app.models.repository import Repository
from app.services.code_intelligence.file_filter import detect_language, should_index_file
from app.services.github_service import GitHubService
from app.services.local_project_service import (
    list_local_tree,
    read_local_file,
    validate_local_directory,
)
from app.services.repository_service import get_user_github_token


@dataclass
class IngestedFileEntry:
    """Normalized file entry produced by either GitHub or local ingestion."""

    path: str
    blob_sha: str
    size: int
    language: str


@dataclass
class ManifestDiff:
    """Incremental diff between existing indexed files and current repository tree."""

    added: List[IngestedFileEntry]
    modified: List[IngestedFileEntry]
    unchanged: List[IngestedFileEntry]
    removed_paths: List[str]


def parse_excluded_dirs(raw_exclusions: Optional[str]) -> Set[str]:
    """Parse comma-separated excluded directory names into lowercase set."""
    if not raw_exclusions:
        return set()
    return {x.strip().lower() for x in raw_exclusions.split(",") if x.strip()}


def _is_excluded_by_repo(file_path: str, excluded_dirs: Set[str]) -> bool:
    if not excluded_dirs:
        return False
    parts = {p.lower() for p in PurePosixPath(file_path).parts[:-1]}
    return bool(parts & excluded_dirs)


class RepositoryIngestionSession:
    """Encapsulates source-agnostic manifest discovery and content retrieval."""

    def __init__(
        self,
        repo: Repository,
        branch: str,
        local_root: Optional[Path] = None,
        github: Optional[GitHubService] = None,
        token: Optional[str] = None,
    ) -> None:
        self.repo = repo
        self.branch = branch
        self.local_root = local_root
        self.github = github
        self.token = token

    @property
    def is_local(self) -> bool:
        return self.local_root is not None

    async def fetch_manifest(self) -> List[IngestedFileEntry]:
        """Retrieve and filter all indexable source files from GitHub or disk."""
        excluded = parse_excluded_dirs(self.repo.excluded_dirs)
        if self.is_local and self.local_root is not None:
            raw_tree = list_local_tree(self.local_root, extra_exclusions=list(excluded))
        else:
            assert self.github is not None
            tree_data = await self.github.get_repository_tree(
                self.repo.owner, self.repo.name, self.branch, access_token=self.token
            )
            raw_tree = tree_data.get("tree", [])

        entries: List[IngestedFileEntry] = []
        for item in raw_tree:
            if item.get("type") != "blob":
                continue
            path = item.get("path", "")
            size = int(item.get("size") or 0)
            if _is_excluded_by_repo(path, excluded):
                continue
            if not should_index_file(path, size):
                continue
            entries.append(
                IngestedFileEntry(
                    path=path,
                    blob_sha=item.get("sha", ""),
                    size=size,
                    language=detect_language(path) or "Unknown",
                )
            )
        return entries

    async def read_file(self, path: str, retries: int = 2) -> Dict[str, object]:
        """Read UTF-8 file content with bounded retry for transient GitHub/IO failures."""
        if self.is_local and self.local_root is not None:
            return read_local_file(self.local_root, path)

        assert self.github is not None
        last_exc: Optional[Exception] = None
        for attempt in range(retries + 1):
            try:
                return await self.github.get_file_content(
                    self.repo.owner,
                    self.repo.name,
                    path=path,
                    ref=self.branch,
                    access_token=self.token,
                )
            except Exception as exc:
                last_exc = exc
                if attempt < retries:
                    await asyncio.sleep(0.35 * (attempt + 1))
        assert last_exc is not None
        raise last_exc


async def open_ingestion_session(
    db: AsyncSession,
    repo: Repository,
    branch: str,
    user_id: Optional[int],
    settings: Settings,
) -> RepositoryIngestionSession:
    """Create a source-agnostic ingestion session for either local or GitHub repo."""
    if repo.source_type == "local" and repo.local_path:
        root = validate_local_directory(repo.local_path)
        return RepositoryIngestionSession(repo=repo, branch=branch, local_root=root)

    token = await get_user_github_token(db, user_id, settings)
    github = GitHubService(settings)
    return RepositoryIngestionSession(
        repo=repo, branch=branch, github=github, token=token
    )


def compute_manifest_diff(
    existing_files: Dict[str, RepositoryFile],
    current_entries: List[IngestedFileEntry],
) -> ManifestDiff:
    """Compute added, modified, unchanged, and removed files for incremental indexing."""
    added: List[IngestedFileEntry] = []
    modified: List[IngestedFileEntry] = []
    unchanged: List[IngestedFileEntry] = []

    current_paths: Set[str] = set()
    for entry in current_entries:
        current_paths.add(entry.path)
        existing = existing_files.get(entry.path)
        if existing is None:
            added.append(entry)
        elif existing.blob_sha == entry.blob_sha:
            unchanged.append(entry)
        else:
            modified.append(entry)

    removed_paths = [p for p in existing_files.keys() if p not in current_paths]
    return ManifestDiff(
        added=added,
        modified=modified,
        unchanged=unchanged,
        removed_paths=removed_paths,
    )
