"""Tests for Phase 09 Automated Testing and Refactoring."""

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.database.session import Base, get_db
from app.main import app
from app.models.intelligence import CodeChunk, RepositoryFile
from app.models.knowledge_graph import KGEdge
from app.models.repository import Repository


@pytest.mark.asyncio
async def test_test_gaps_generation_and_refactoring_plan():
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
                name="billing-engine",
                full_name="org/billing-engine",
                owner="org",
                html_url="https://github.com/org/billing-engine",
                default_branch="main",
                is_private=False,
            )
            session.add(repo)
            await session.flush()

            f_inv = RepositoryFile(
                repository_id=repo.id,
                file_path="app/services/invoice.py",
                language="Python",
                blob_sha="i1",
                size_bytes=2000,
                line_count=340,
            )
            session.add(f_inv)
            await session.flush()

            session.add_all(
                [
                    CodeChunk(
                        repository_id=repo.id,
                        file_id=f_inv.id,
                        file_path="app/services/invoice.py",
                        language="Python",
                        symbol_name="compute_total",
                        symbol_type="function",
                        start_line=10,
                        end_line=35,
                        content="def compute_total(items):\n    return sum(items)\n",
                    ),
                    KGEdge(
                        repository_id=repo.id,
                        source_key="file:app/api/checkout.py",
                        target_key="file:app/services/invoice.py",
                        edge_type="IMPORTS",
                    ),
                ]
            )
            await session.commit()
            repo_id = repo.id

        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            res_gaps = await client.get(f"/api/v1/repositories/{repo_id}/testing/gaps")
            assert res_gaps.status_code == 200
            gaps = res_gaps.json()
            assert gaps["status"] == "completed"
            assert any(c["file_path"] == "app/services/invoice.py" for c in gaps["untested_candidates"])

            res_gen = await client.post(
                f"/api/v1/repositories/{repo_id}/testing/generate",
                json={"file_path": "app/services/invoice.py"},
            )
            assert res_gen.status_code == 200
            gen = res_gen.json()
            assert gen["framework"] == "pytest"
            assert "compute_total" in gen["covered_symbols"]
            assert "def test_compute_total_happy_path" in gen["test_code"]

            res_ref = await client.get(f"/api/v1/repositories/{repo_id}/refactoring/plan")
            assert res_ref.status_code == 200
            ref = res_ref.json()
            assert ref["status"] == "completed"
            assert any(op["file_path"] == "app/services/invoice.py" for op in ref["opportunities"])
    finally:
        app.dependency_overrides.clear()
        await engine.dispose()
