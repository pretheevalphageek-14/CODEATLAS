"""Tests for Phase 03: file filtering, Tree-sitter AST parsing, chunking, and indexing API."""

from unittest.mock import AsyncMock, patch

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.models.repository import Repository
from app.services.code_intelligence.ast_parser import parse_source_code
from app.services.code_intelligence.file_filter import detect_language, should_index_file


def test_file_filtering_and_language_detection() -> None:
    assert should_index_file("backend/app/main.py", 1200) is True
    assert should_index_file("frontend/src/app/page.tsx", 2500) is True
    assert should_index_file("node_modules/react/index.js", 500) is False
    assert should_index_file("backend/.venv/lib/site.py", 500) is False
    assert should_index_file(".env", 100) is False
    assert should_index_file("assets/logo.png", 1000) is False
    assert should_index_file("package-lock.json", 50000) is False
    assert should_index_file("big.py", 500 * 1024) is False

    assert detect_language("app/main.py") == "Python"
    assert detect_language("src/App.tsx") == "TSX"
    assert detect_language("Dockerfile") == "Dockerfile"


def test_tree_sitter_python_ast_parsing() -> None:
    sample_py = (
        "import os\n"
        "from app.core.config import Settings\n\n"
        "class AuthService:\n"
        "    def verify_token(self, token: str) -> bool:\n"
        "        return bool(token)\n\n"
        "def helper_fn() -> int:\n"
        "    return 42\n"
    )
    res = parse_source_code("app/services/auth.py", "Python", sample_py)
    symbol_names = [c.symbol_name for c in res.chunks]
    assert "AuthService" in symbol_names
    assert "AuthService.verify_token" in symbol_names
    assert "helper_fn" in symbol_names

    targets = {d.target_module for d in res.dependencies}
    assert "os" in targets
    assert "app.core.config" in targets


def test_tree_sitter_typescript_ast_parsing() -> None:
    sample_ts = (
        "import { useState } from 'react';\n"
        "import { fetchHealth } from '@/lib/api';\n\n"
        "export interface UserProfile {\n"
        "  id: number;\n"
        "  name: string;\n"
        "}\n\n"
        "export function greetUser(name: string): string {\n"
        "  return `Hello ${name}`;\n"
        "}\n"
    )
    res = parse_source_code("src/utils/greet.ts", "TypeScript", sample_ts)
    symbol_names = [c.symbol_name for c in res.chunks]
    assert "UserProfile" in symbol_names
    assert "greetUser" in symbol_names

    dep_map = {d.target_module: d.is_internal for d in res.dependencies}
    assert dep_map["react"] is False
    assert dep_map["@/lib/api"] is True


@pytest.mark.asyncio
async def test_indexing_endpoints_overview_and_pipeline(
    async_client: AsyncClient, db_session: AsyncSession
) -> None:
    # Empty overview initially
    overview_res = await async_client.get("/api/v1/indexing/overview")
    assert overview_res.status_code == 200
    assert overview_res.json()["total_indexed_files"] == 0

    repo = Repository(
        owner="octocat",
        name="demo",
        full_name="octocat/demo",
        html_url="https://github.com/octocat/demo",
        default_branch="main",
        selected_branch="main",
        is_private=False,
    )
    db_session.add(repo)
    await db_session.commit()
    await db_session.refresh(repo)

    # Mock enqueue_indexing_job so API test verifies job creation without background DB session race
    from app.models.intelligence import IndexingJob

    async def fake_enqueue(db, repo, branch, incremental, user_id, settings):
        job = IndexingJob(
            repository_id=repo.id,
            branch=branch,
            status="queued",
            incremental=incremental,
        )
        db.add(job)
        await db.commit()
        await db.refresh(job)
        return job

    with patch(
        "app.api.v1.indexing.enqueue_indexing_job",
        new=AsyncMock(side_effect=fake_enqueue),
    ):
        start_res = await async_client.post(f"/api/v1/repositories/{repo.id}/index")
        assert start_res.status_code == 202
        job_data = start_res.json()
        assert job_data["status"] == "queued"

        jobs_res = await async_client.get(
            f"/api/v1/repositories/{repo.id}/indexing/jobs"
        )
        assert jobs_res.status_code == 200
        assert len(jobs_res.json()) == 1

        cancel_res = await async_client.post(
            f"/api/v1/repositories/{repo.id}/indexing/jobs/{job_data['id']}/cancel"
        )
        assert cancel_res.status_code == 200
        assert cancel_res.json()["status"] == "cancelled"

        intel_res = await async_client.get(
            f"/api/v1/repositories/{repo.id}/intelligence"
        )
        assert intel_res.status_code == 200
        assert intel_res.json()["indexed_files"] == 0
