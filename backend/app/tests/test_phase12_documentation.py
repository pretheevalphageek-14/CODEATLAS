"""Tests for Phase 12 Documentation and Knowledge Center."""

import json
import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.database.session import Base, get_db
from app.main import app
from app.models.intelligence import RepositoryFile
from app.models.knowledge_graph import KGEdge
from app.models.repository import Repository
from app.models.reverse_engineering import ReverseEngineeringReport


@pytest.mark.asyncio
async def test_documentation_includes_kg_and_reverse_engineering():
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
                name="docs-repo",
                full_name="org/docs-repo",
                owner="org",
                html_url="https://github.com/org/docs-repo",
                default_branch="main",
                is_private=False,
            )
            session.add(repo)
            await session.flush()

            session.add_all(
                [
                    RepositoryFile(
                        repository_id=repo.id,
                        file_path="app/main.py",
                        language="Python",
                        blob_sha="d1",
                        size_bytes=300,
                        line_count=25,
                    ),
                    KGEdge(
                        repository_id=repo.id,
                        source_key="file:app/main.py",
                        target_key="file:app/routes.py",
                        edge_type="IMPORTS",
                    ),
                    ReverseEngineeringReport(
                        repository_id=repo.id,
                        scan_mode="deep_analysis",
                        status="completed",
                        summary="Deep Analysis completed",
                        api_endpoints_json=json.dumps(
                            [
                                {
                                    "method": "GET",
                                    "path": "/health",
                                    "file_path": "app/main.py",
                                    "line_number": 10,
                                }
                            ]
                        ),
                        database_models_json=json.dumps(
                            [
                                {
                                    "model_name": "Account",
                                    "orm": "SQLAlchemy",
                                    "file_path": "app/models.py",
                                }
                            ]
                        ),
                    ),
                ]
            )
            await session.commit()
            repo_id = repo.id

        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            res = await client.post(
                f"/api/v1/repositories/{repo_id}/documentation/generate",
                json={"doc_type": "architecture"},
            )
            assert res.status_code == 200
            md = res.json()["content_markdown"]
            assert "Knowledge Graph Hub Modules" in md
            assert "GET /health" in md
            assert "Account" in md
    finally:
        app.dependency_overrides.clear()
        await engine.dispose()
