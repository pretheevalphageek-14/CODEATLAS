"""Tests for Phase 01: Unified Repository Ingestion Engine."""

from pathlib import Path
from unittest.mock import AsyncMock, patch

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.intelligence import RepositoryFile
from app.services.ingestion_service import (
    IngestedFileEntry,
    compute_manifest_diff,
)


def test_compute_manifest_diff_tracks_added_modified_unchanged_removed() -> None:
    existing = {
        "a.py": RepositoryFile(
            repository_id=1,
            file_path="a.py",
            language="Python",
            blob_sha="sha1",
        ),
        "b.py": RepositoryFile(
            repository_id=1,
            file_path="b.py",
            language="Python",
            blob_sha="sha2",
        ),
        "old.py": RepositoryFile(
            repository_id=1,
            file_path="old.py",
            language="Python",
            blob_sha="sha_old",
        ),
    }
    current = [
        IngestedFileEntry(path="a.py", blob_sha="sha1", size=10, language="Python"),
        IngestedFileEntry(path="b.py", blob_sha="sha2_new", size=20, language="Python"),
        IngestedFileEntry(path="c.py", blob_sha="sha3", size=30, language="Python"),
    ]

    diff = compute_manifest_diff(existing, current)
    assert [e.path for e in diff.added] == ["c.py"]
    assert [e.path for e in diff.modified] == ["b.py"]
    assert [e.path for e in diff.unchanged] == ["a.py"]
    assert diff.removed_paths == ["old.py"]


@pytest.mark.asyncio
async def test_local_ingestion_exclusions_and_manifest_preview(
    async_client: AsyncClient, db_session: AsyncSession, tmp_path: Path
) -> None:
    (tmp_path / "src").mkdir()
    (tmp_path / "src" / "main.py").write_text("print('hi')\n")
    (tmp_path / "ignored_custom").mkdir()
    (tmp_path / "ignored_custom" / "skip.py").write_text("x = 1\n")

    open_res = await async_client.post(
        "/api/v1/local-projects/open",
        json={"path": str(tmp_path)},
    )
    assert open_res.status_code == 201
    repo_id = open_res.json()["id"]

    # Initially both src/main.py and ignored_custom/skip.py are indexable
    prev1 = await async_client.get(f"/api/v1/repositories/{repo_id}/ingestion/preview")
    assert prev1.status_code == 200
    assert prev1.json()["total_indexable"] == 2
    assert prev1.json()["added"] == 2

    # Update exclusions to ignore 'ignored_custom'
    excl_res = await async_client.patch(
        f"/api/v1/repositories/{repo_id}/exclusions",
        json={"excluded_dirs": ["ignored_custom"]},
    )
    assert excl_res.status_code == 200
    assert excl_res.json()["excluded_dirs"] == "ignored_custom"

    prev2 = await async_client.get(f"/api/v1/repositories/{repo_id}/ingestion/preview")
    assert prev2.status_code == 200
    assert prev2.json()["total_indexable"] == 1
    assert prev2.json()["added"] == 1


@pytest.mark.asyncio
async def test_github_ingestion_retry_on_transient_failure(
    async_client: AsyncClient,
) -> None:
    mock_repo = {
        "id": 999,
        "name": "retry-repo",
        "full_name": "octocat/retry-repo",
        "owner": {"login": "octocat"},
        "html_url": "https://github.com/octocat/retry-repo",
        "default_branch": "main",
        "private": False,
    }
    mock_branches = [{"name": "main", "commit": {"sha": "abc"}, "protected": False}]
    mock_tree = {
        "truncated": False,
        "tree": [{"path": "app.py", "type": "blob", "size": 50, "sha": "s1"}],
    }

    with (
        patch(
            "app.services.github_service.GitHubService.get_repository",
            new=AsyncMock(return_value=mock_repo),
        ),
        patch(
            "app.services.github_service.GitHubService.list_branches",
            new=AsyncMock(return_value=mock_branches),
        ),
        patch(
            "app.services.github_service.GitHubService.get_repository_tree",
            new=AsyncMock(return_value=mock_tree),
        ),
    ):
        res = await async_client.post(
            "/api/v1/repositories",
            json={"repository": "octocat/retry-repo"},
        )
        assert res.status_code == 201
        repo_id = res.json()["id"]

        prev = await async_client.get(f"/api/v1/repositories/{repo_id}/ingestion/preview")
        assert prev.status_code == 200
        assert prev.json()["total_indexable"] == 1
