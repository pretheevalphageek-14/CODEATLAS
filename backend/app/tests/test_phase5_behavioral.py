"""Tests for Phase 05 Behavioral and Execution Intelligence."""

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.database.session import Base, get_db
from app.main import app
from app.models.intelligence import CodeChunk, RepositoryFile
from app.models.knowledge_graph import KGEdge, KGNode
from app.models.repository import Repository


@pytest.mark.asyncio
async def test_behavioral_overview_and_trace():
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
                name="worker-svc",
                full_name="org/worker-svc",
                owner="org",
                html_url="https://github.com/org/worker-svc",
                default_branch="main",
                is_private=False,
            )
            session.add_all([empty_repo, repo])
            await session.flush()

            f_handler = RepositoryFile(
                repository_id=repo.id,
                file_path="app/handler.py",
                language="Python",
                blob_sha="h1",
                size_bytes=400,
                line_count=30,
            )
            f_worker = RepositoryFile(
                repository_id=repo.id,
                file_path="app/worker.py",
                language="Python",
                blob_sha="h2",
                size_bytes=600,
                line_count=55,
            )
            session.add_all([f_handler, f_worker])
            await session.flush()

            session.add_all(
                [
                    CodeChunk(
                        repository_id=repo.id,
                        file_id=f_handler.id,
                        file_path="app/handler.py",
                        language="Python",
                        symbol_name="handle_job",
                        symbol_type="function",
                        start_line=1,
                        end_line=15,
                        content=(
                            "async def handle_job(payload):\n"
                            "    if not payload:\n"
                            "        return None\n"
                            "    return await run_worker(payload)\n"
                        ),
                    ),
                    CodeChunk(
                        repository_id=repo.id,
                        file_id=f_worker.id,
                        file_path="app/worker.py",
                        language="Python",
                        symbol_name="run_worker",
                        symbol_type="function",
                        start_line=1,
                        end_line=20,
                        content=(
                            "async def run_worker(payload):\n"
                            "    try:\n"
                            "        await httpx.post('https://example.com', json=payload)\n"
                            "        db.commit()\n"
                            "    except Exception:\n"
                            "        pass\n"
                        ),
                    ),
                    KGNode(
                        repository_id=repo.id,
                        node_key="file:app/handler.py",
                        node_type="file",
                        name="handler.py",
                        file_path="app/handler.py",
                        language="Python",
                    ),
                    KGNode(
                        repository_id=repo.id,
                        node_key="file:app/worker.py",
                        node_type="file",
                        name="worker.py",
                        file_path="app/worker.py",
                        language="Python",
                    ),
                    KGEdge(
                        repository_id=repo.id,
                        source_key="file:app/handler.py",
                        target_key="file:app/worker.py",
                        edge_type="CALLS",
                    ),
                ]
            )
            await session.commit()
            empty_id = empty_repo.id
            repo_id = repo.id

        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            res_empty = await client.get(f"/api/v1/repositories/{empty_id}/behavioral/overview")
            assert res_empty.status_code == 200
            assert res_empty.json()["status"] == "needs_indexing"

            res_overview = await client.get(f"/api/v1/repositories/{repo_id}/behavioral/overview")
            assert res_overview.status_code == 200
            ov = res_overview.json()
            assert ov["status"] == "completed"
            assert ov["async_symbol_count"] == 2
            assert ov["side_effect_symbol_count"] == 1
            assert len(ov["entry_flows"]) >= 1
            assert len(ov["complexity_hotspots"]) >= 1

            res_trace = await client.post(
                f"/api/v1/repositories/{repo_id}/behavioral/trace",
                json={"target_key": "file:app/handler.py", "direction": "downstream", "max_depth": 3},
            )
            assert res_trace.status_code == 200
            tr = res_trace.json()
            assert "file:app/worker.py" in tr["visited_nodes"]
            assert "network_io" in tr["reached_side_effects"]
            assert "database_write" in tr["reached_side_effects"]
    finally:
        app.dependency_overrides.clear()
        await engine.dispose()
