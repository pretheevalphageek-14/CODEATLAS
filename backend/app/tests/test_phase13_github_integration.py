"""Tests for Phase 13 Advanced GitHub Integration."""

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.database.session import Base, get_db
from app.main import app
from app.models.repository import Repository, RepositoryBranch


@pytest.mark.asyncio
async def test_github_integration_status_endpoint():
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
                name="gh-sync",
                full_name="org/gh-sync",
                owner="org",
                source_type="github",
                html_url="https://github.com/org/gh-sync",
                default_branch="main",
                selected_branch="main",
                is_private=False,
            )
            session.add(repo)
            await session.flush()

            session.add(
                RepositoryBranch(
                    repository_id=repo.id,
                    name="main",
                    commit_sha="abc123",
                    is_protected=True,
                )
            )
            await session.commit()
            repo_id = repo.id

        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            res = await client.get(f"/api/v1/repositories/{repo_id}/github/status")
            assert res.status_code == 200
            data = res.json()
            assert data["source_type"] == "github"
            assert data["default_branch"] == "main"
            assert data["cached_branches_count"] == 1
    finally:
        app.dependency_overrides.clear()
        await engine.dispose()
