"""Tests for Phase 08 AI Code Review (KG blast radius) and Debugging context."""

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.database.session import Base, get_db
from app.main import app
from app.models.analysis import AnalysisFinding
from app.models.knowledge_graph import KGEdge
from app.models.repository import Repository


@pytest.mark.asyncio
async def test_local_diff_review_and_bug_debug_context():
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
                name="core-lib",
                full_name="org/core-lib",
                owner="org",
                html_url="https://github.com/org/core-lib",
                default_branch="main",
                is_private=False,
            )
            session.add(repo)
            await session.flush()

            session.add_all(
                [
                    KGEdge(
                        repository_id=repo.id,
                        source_key="file:app/api/orders.py",
                        target_key="file:app/auth.py",
                        edge_type="IMPORTS",
                    ),
                    KGEdge(
                        repository_id=repo.id,
                        source_key="file:app/api/billing.py",
                        target_key="file:app/auth.py",
                        edge_type="IMPORTS",
                    ),
                    KGEdge(
                        repository_id=repo.id,
                        source_key="file:app/auth.py",
                        target_key="file:app/db.py",
                        edge_type="IMPORTS",
                    ),
                    AnalysisFinding(
                        repository_id=repo.id,
                        file_path="app/auth.py",
                        line_number=18,
                        title="Bare except block",
                        description="Swallows exceptions silently.",
                        severity="medium",
                        evidence="except:",
                        suggested_correction="Catch specific exception types.",
                        verification_status="static_verified",
                        rule_id="PY-BARE-EXCEPT",
                    ),
                ]
            )
            await session.commit()
            repo_id = repo.id

        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            diff = (
                "+++ b/app/auth.py\n"
                "+def verify(tok):\n"
                "+    try:\n"
                "+        return eval(tok)\n"
                "+    except:\n"
                "+        return None\n"
            )
            res_diff = await client.post(
                f"/api/v1/repositories/{repo_id}/reviews/analyze-diff",
                json={"title": "Auth hotfix", "diff_text": diff},
            )
            assert res_diff.status_code == 200
            rev = res_diff.json()
            assert rev["risk_level"] == "high"
            assert any("Knowledge Graph blast radius" in f["message"] for f in rev["findings"])
            assert any(f["category"] == "security" for f in rev["findings"])

            res_dbg = await client.get(
                f"/api/v1/repositories/{repo_id}/bugs/debug-context",
                params={"file_path": "app/auth.py"},
            )
            assert res_dbg.status_code == 200
            dbg = res_dbg.json()
            assert "app/api/orders.py" in dbg["imported_by"]
            assert "app/api/billing.py" in dbg["imported_by"]
            assert "app/db.py" in dbg["imports_or_calls"]
            assert len(dbg["findings"]) == 1
    finally:
        app.dependency_overrides.clear()
        await engine.dispose()
