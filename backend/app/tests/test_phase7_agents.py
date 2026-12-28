"""Tests for Phase 07 Autonomous AI Agent System."""

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.database.session import Base, get_db
from app.main import app
from app.models.intelligence import CodeChunk, RepositoryFile
from app.models.knowledge_graph import KGEdge, KGNode
from app.models.repository import Repository


@pytest.mark.asyncio
async def test_sandboxed_autonomous_agent_run():
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    session_factory = async_sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)

    async def override_get_db():
        async with session_factory() as session:
            yield session

    app.dependency_overrides[get_db] = override_get_db

    try:
        async with session_factory() as session:
            empty_repo = Repository(
                name="empty",
                full_name="org/empty",
                owner="org",
                html_url="https://github.com/org/empty",
                default_branch="main",
                is_private=False,
            )
            repo = Repository(
                name="payments",
                full_name="org/payments",
                owner="org",
                html_url="https://github.com/org/payments",
                default_branch="main",
                is_private=False,
            )
            session.add_all([empty_repo, repo])
            await session.flush()

            f_pay = RepositoryFile(
                repository_id=repo.id,
                file_path="app/payments/charge.py",
                language="Python",
                blob_sha="p1",
                size_bytes=500,
                line_count=40,
            )
            session.add(f_pay)
            await session.flush()

            session.add_all(
                [
                    CodeChunk(
                        repository_id=repo.id,
                        file_id=f_pay.id,
                        file_path="app/payments/charge.py",
                        language="Python",
                        symbol_name="create_charge",
                        symbol_type="function",
                        start_line=1,
                        end_line=20,
                        content="async def create_charge(amount):\n    if amount <= 0:\n        raise ValueError('bad amount')\n    return amount\n",
                    ),
                    KGNode(
                        repository_id=repo.id,
                        node_key="file:app/payments/charge.py",
                        node_type="file",
                        name="charge.py",
                        file_path="app/payments/charge.py",
                        language="Python",
                    ),
                    KGEdge(
                        repository_id=repo.id,
                        source_key="file:app/payments/charge.py",
                        target_key="symbol:app/payments/charge.py::create_charge",
                        edge_type="DEFINES",
                    ),
                ]
            )
            await session.commit()
            empty_id = empty_repo.id
            repo_id = repo.id

        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            res_empty = await client.post(
                f"/api/v1/repositories/{empty_id}/agents/run",
                json={"agent_role": "bug_hunter", "goal": "Audit charge validation"},
            )
            assert res_empty.status_code == 200
            assert res_empty.json()["status"] == "needs_indexing"

            res_run = await client.post(
                f"/api/v1/repositories/{repo_id}/agents/run",
                json={"agent_role": "bug_hunter", "goal": "Audit charge validation", "max_steps": 4},
            )
            assert res_run.status_code == 200
            data = res_run.json()
            assert data["status"] == "completed"
            assert len(data["steps"]) == 4
            assert data["steps"][0]["tool_name"] == "search_knowledge_graph"
            assert all(p["applied_to_host"] is False for p in data["proposed_patches"])

            res_list = await client.get(f"/api/v1/repositories/{repo_id}/agents/runs")
            assert res_list.status_code == 200
            assert len(res_list.json()) == 1
    finally:
        app.dependency_overrides.clear()
        await engine.dispose()
