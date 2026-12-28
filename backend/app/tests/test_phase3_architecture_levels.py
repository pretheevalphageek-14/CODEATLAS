"""Tests for Phase 03: Multi-level Architecture Views from Knowledge Graph."""

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.intelligence import CodeChunk, FileDependency, RepositoryFile
from app.models.repository import Repository


@pytest.mark.asyncio
async def test_multi_level_architecture_views(
    async_client: AsyncClient, db_session: AsyncSession
) -> None:
    repo = Repository(
        owner="octocat",
        name="arch-levels",
        full_name="octocat/arch-levels",
        html_url="https://github.com/octocat/arch-levels",
        default_branch="main",
        selected_branch="main",
        is_private=False,
    )
    db_session.add(repo)
    await db_session.flush()

    f1 = RepositoryFile(
        repository_id=repo.id,
        file_path="core/base.py",
        language="Python",
        blob_sha="s1",
        line_count=10,
    )
    f2 = RepositoryFile(
        repository_id=repo.id,
        file_path="api/handler.py",
        language="Python",
        blob_sha="s2",
        line_count=15,
    )
    db_session.add_all([f1, f2])
    await db_session.flush()

    c1 = CodeChunk(
        repository_id=repo.id,
        file_id=f1.id,
        file_path="core/base.py",
        language="Python",
        symbol_name="BaseHandler",
        symbol_type="class",
        start_line=1,
        end_line=3,
        content="class BaseHandler:\n    pass",
    )
    c2 = CodeChunk(
        repository_id=repo.id,
        file_id=f1.id,
        file_path="core/base.py",
        language="Python",
        symbol_name="compute",
        symbol_type="function",
        start_line=5,
        end_line=7,
        content="def compute():\n    return 1",
    )
    c3 = CodeChunk(
        repository_id=repo.id,
        file_id=f2.id,
        file_path="api/handler.py",
        language="Python",
        symbol_name="ApiHandler",
        symbol_type="class",
        start_line=1,
        end_line=3,
        content="class ApiHandler(BaseHandler):\n    pass",
    )
    c4 = CodeChunk(
        repository_id=repo.id,
        file_id=f2.id,
        file_path="api/handler.py",
        language="Python",
        symbol_name="handle",
        symbol_type="function",
        start_line=5,
        end_line=7,
        content="def handle():\n    return compute()",
    )
    dep = FileDependency(
        repository_id=repo.id,
        source_file_id=f2.id,
        source_path="api/handler.py",
        target_module="core.base",
        dependency_type="from_import",
        is_internal=True,
    )
    db_session.add_all([c1, c2, c3, c4, dep])
    await db_session.commit()

    await async_client.post(f"/api/v1/repositories/{repo.id}/knowledge-graph/rebuild")

    mod_res = await async_client.get(
        f"/api/v1/repositories/{repo.id}/architecture/levels",
        params={"level": "module"},
    )
    assert mod_res.status_code == 200
    assert len(mod_res.json()["nodes"]) == 2
    assert len(mod_res.json()["edges"]) == 1

    call_res = await async_client.get(
        f"/api/v1/repositories/{repo.id}/architecture/levels",
        params={"level": "call_graph"},
    )
    assert call_res.status_code == 200
    assert call_res.json()["edges"][0]["edge_type"] == "CALLS"

    inh_res = await async_client.get(
        f"/api/v1/repositories/{repo.id}/architecture/levels",
        params={"level": "inheritance"},
    )
    assert inh_res.status_code == 200
    assert inh_res.json()["edges"][0]["edge_type"] == "INHERITS"
