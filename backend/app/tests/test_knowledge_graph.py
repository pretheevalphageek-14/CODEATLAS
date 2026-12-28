"""Tests for Phase 02: Repository Intelligence Engine & Knowledge Graph."""

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.intelligence import CodeChunk, FileDependency, RepositoryFile
from app.models.repository import Repository
from app.services.code_intelligence.ast_parser import parse_source_code


def test_ast_extracts_python_calls_and_inheritance() -> None:
    code = (
        "class BaseService:\n"
        "    def validate(self):\n"
        "        return True\n\n"
        "class AuthService(BaseService):\n"
        "    def login(self):\n"
        "        return helper_check()\n\n"
        "def helper_check():\n"
        "    return 1\n"
    )
    res = parse_source_code("app/auth.py", "Python", code)
    assert any(
        inh.class_name == "AuthService" and inh.base_name == "BaseService"
        for inh in res.inheritances
    )
    assert any(
        c.caller_symbol == "AuthService.login" and c.callee_name == "helper_check"
        for c in res.calls
    )


@pytest.mark.asyncio
async def test_knowledge_graph_rebuild_query_and_neighbors(
    async_client: AsyncClient, db_session: AsyncSession
) -> None:
    repo = Repository(
        owner="octocat",
        name="kg-demo",
        full_name="octocat/kg-demo",
        html_url="https://github.com/octocat/kg-demo",
        default_branch="main",
        selected_branch="main",
        is_private=False,
    )
    db_session.add(repo)
    await db_session.flush()

    f1 = RepositoryFile(
        repository_id=repo.id,
        file_path="app/base.py",
        language="Python",
        blob_sha="s1",
        size_bytes=120,
        line_count=10,
    )
    f2 = RepositoryFile(
        repository_id=repo.id,
        file_path="app/service.py",
        language="Python",
        blob_sha="s2",
        size_bytes=180,
        line_count=15,
    )
    db_session.add_all([f1, f2])
    await db_session.flush()

    c1 = CodeChunk(
        repository_id=repo.id,
        file_id=f1.id,
        file_path="app/base.py",
        language="Python",
        symbol_name="BaseRunner",
        symbol_type="class",
        start_line=1,
        end_line=4,
        content="class BaseRunner:\n    pass",
    )
    c2 = CodeChunk(
        repository_id=repo.id,
        file_id=f1.id,
        file_path="app/base.py",
        language="Python",
        symbol_name="helper_fn",
        symbol_type="function",
        start_line=6,
        end_line=8,
        content="def helper_fn():\n    return 42",
    )
    c3 = CodeChunk(
        repository_id=repo.id,
        file_id=f2.id,
        file_path="app/service.py",
        language="Python",
        symbol_name="AppRunner",
        symbol_type="class",
        start_line=1,
        end_line=5,
        content="class AppRunner(BaseRunner):\n    pass",
    )
    c4 = CodeChunk(
        repository_id=repo.id,
        file_id=f2.id,
        file_path="app/service.py",
        language="Python",
        symbol_name="run_all",
        symbol_type="function",
        start_line=7,
        end_line=10,
        content="def run_all():\n    return helper_fn()",
    )
    dep = FileDependency(
        repository_id=repo.id,
        source_file_id=f2.id,
        source_path="app/service.py",
        target_module="app.base",
        dependency_type="from_import",
        is_internal=True,
    )
    db_session.add_all([c1, c2, c3, c4, dep])
    await db_session.commit()

    rebuild_res = await async_client.post(
        f"/api/v1/repositories/{repo.id}/knowledge-graph/rebuild"
    )
    assert rebuild_res.status_code == 200
    kg = rebuild_res.json()
    assert kg["node_counts"]["module"] == 1
    assert kg["node_counts"]["file"] == 2
    assert kg["node_counts"]["class"] == 2
    assert kg["node_counts"]["function"] == 2
    assert kg["edge_counts"]["CONTAINS"] >= 6
    assert kg["edge_counts"]["IMPORTS"] == 1
    assert kg["edge_counts"]["CALLS"] == 1
    assert kg["edge_counts"]["INHERITS"] == 1

    # Query filtered by node_type and search
    filter_res = await async_client.get(
        f"/api/v1/repositories/{repo.id}/knowledge-graph",
        params={"node_type": "function", "search": "helper"},
    )
    assert filter_res.status_code == 200
    assert len(filter_res.json()["nodes"]) == 1
    assert filter_res.json()["nodes"][0]["name"] == "helper_fn"

    # Neighbors endpoint
    neighbors_res = await async_client.get(
        f"/api/v1/repositories/{repo.id}/knowledge-graph/neighbors",
        params={"node_key": "symbol:app/base.py::helper_fn"},
    )
    assert neighbors_res.status_code == 200
    incoming_types = {e["edge_type"] for e in neighbors_res.json()["incoming"]}
    assert "CALLS" in incoming_types
    assert "CONTAINS" in incoming_types
