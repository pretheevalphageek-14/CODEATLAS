"""Tests for Desktop Phases D03–D05: local project opening, path safety, and indexing."""

from pathlib import Path

import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_open_explore_and_guard_local_project(
    async_client: AsyncClient, tmp_path: Path
) -> None:
    # Create a sample local repository with .git metadata and ignored node_modules
    (tmp_path / ".git").mkdir()
    (tmp_path / ".git" / "HEAD").write_text("ref: refs/heads/feature-desktop\n")
    (tmp_path / "node_modules").mkdir()
    (tmp_path / "node_modules" / "ignored.js").write_text("console.log('ignored');")
    (tmp_path / "app.py").write_text("def greet():\n    return 'hello desktop'\n")

    open_res = await async_client.post(
        "/api/v1/local-projects/open",
        json={"path": str(tmp_path)},
    )
    assert open_res.status_code == 201
    repo = open_res.json()
    assert repo["source_type"] == "local"
    assert repo["selected_branch"] == "feature-desktop"

    # Tree excludes node_modules and .git
    tree_res = await async_client.get(f"/api/v1/repositories/{repo['id']}/tree")
    assert tree_res.status_code == 200
    paths = [e["path"] for e in tree_res.json()["entries"]]
    assert "app.py" in paths
    assert "node_modules/ignored.js" not in paths

    # File read returns content
    file_res = await async_client.get(
        f"/api/v1/repositories/{repo['id']}/file",
        params={"path": "app.py"},
    )
    assert file_res.status_code == 200
    assert "hello desktop" in file_res.json()["content"]

    # Path traversal outside project root is blocked with 403
    escape_res = await async_client.get(
        f"/api/v1/repositories/{repo['id']}/file",
        params={"path": "../../Windows/win.ini"},
    )
    assert escape_res.status_code == 403

    # Recent projects includes the opened local project
    recent_res = await async_client.get("/api/v1/local-projects/recent")
    assert recent_res.status_code == 200
    assert any(r["id"] == repo["id"] for r in recent_res.json())
