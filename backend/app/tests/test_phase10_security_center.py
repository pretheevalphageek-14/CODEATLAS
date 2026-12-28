"""Tests for Phase 10 Security Intelligence Center."""

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.database.session import Base, get_db
from app.main import app
from app.models.intelligence import FileDependency, RepositoryFile
from app.models.knowledge_graph import KGEdge
from app.models.repository import Repository
from app.models.security_docs import SecurityFinding


@pytest.mark.asyncio
async def test_security_center_overview_and_attack_surface():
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
                name="sec-api",
                full_name="org/sec-api",
                owner="org",
                html_url="https://github.com/org/sec-api",
                default_branch="main",
                is_private=False,
            )
            session.add(repo)
            await session.flush()

            f_sql = RepositoryFile(
                repository_id=repo.id,
                file_path="app/db/query.py",
                language="Python",
                blob_sha="q1",
                size_bytes=200,
                line_count=20,
            )
            session.add(f_sql)
            await session.flush()

            session.add_all(
                [
                    SecurityFinding(
                        repository_id=repo.id,
                        file_path="app/db/query.py",
                        line_number=12,
                        category="injection",
                        title="Potential SQL injection",
                        description="String formatting in SQL query.",
                        severity="high",
                        evidence="cursor.execute(f'SELECT * FROM {t}')",
                        remediation="Use parameterized queries.",
                        verification_status="pattern_matched",
                    ),
                    KGEdge(
                        repository_id=repo.id,
                        source_key="file:app/api/search.py",
                        target_key="file:app/db/query.py",
                        edge_type="IMPORTS",
                    ),
                    FileDependency(
                        repository_id=repo.id,
                        source_file_id=f_sql.id,
                        source_path="app/db/query.py",
                        target_module="sqlalchemy",
                        dependency_type="import",
                        is_internal=False,
                    ),
                ]
            )
            await session.commit()
            repo_id = repo.id

        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            res = await client.get(f"/api/v1/repositories/{repo_id}/security/overview")
            assert res.status_code == 200
            data = res.json()
            assert data["total_findings"] == 1
            assert data["external_dependency_count"] == 1
            assert data["severity_counts"]["high"] == 1
            assert data["attack_surface"][0]["vulnerable_file"] == "app/db/query.py"
            assert "app/api/search.py" in data["attack_surface"][0]["upstream_callers"]
    finally:
        app.dependency_overrides.clear()
        await engine.dispose()
