"""Tests for Phase 11 Developer Analytics (KG coupling & technical debt)."""

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.database.session import Base, get_db
from app.main import app
from app.models.intelligence import RepositoryFile
from app.models.knowledge_graph import KGEdge, KGNode
from app.models.repository import Repository


@pytest.mark.asyncio
async def test_repository_coupling_analytics():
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
            repo = Repository(
                name="analytics-repo",
                full_name="org/analytics-repo",
                owner="org",
                html_url="https://github.com/org/analytics-repo",
                default_branch="main",
                is_private=False,
            )
            session.add(repo)
            await session.flush()

            session.add_all(
                [
                    RepositoryFile(
                        repository_id=repo.id,
                        file_path="app/core/hub.py",
                        language="Python",
                        blob_sha="a1",
                        size_bytes=1800,
                        line_count=350,
                    ),
                    KGNode(
                        repository_id=repo.id,
                        node_key="file:app/core/hub.py",
                        node_type="file",
                        name="hub.py",
                        file_path="app/core/hub.py",
                        language="Python",
                    ),
                    KGEdge(
                        repository_id=repo.id,
                        source_key="file:app/a.py",
                        target_key="file:app/core/hub.py",
                        edge_type="IMPORTS",
                    ),
                    KGEdge(
                        repository_id=repo.id,
                        source_key="file:app/b.py",
                        target_key="file:app/core/hub.py",
                        edge_type="IMPORTS",
                    ),
                ]
            )
            await session.commit()
            repo_id = repo.id

        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            res = await client.get(f"/api/v1/repositories/{repo_id}/analytics/coupling")
            assert res.status_code == 200
            data = res.json()
            assert data["total_kg_nodes"] == 1
            assert data["total_kg_edges"] == 2
            assert data["top_coupled_files"][0]["file_path"] == "app/core/hub.py"
            assert data["top_coupled_files"][0]["fan_in"] == 2
            assert any("300 lines" in item for item in data["technical_debt_indicators"])
    finally:
        app.dependency_overrides.clear()
        await engine.dispose()
