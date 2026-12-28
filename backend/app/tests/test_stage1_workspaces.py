"""Tests for Stage 1 Multi-Workspace Management & Backup/Restore."""

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.database.session import Base, get_db
from app.main import app


@pytest.mark.asyncio
async def test_workspace_crud_and_backup_restore():
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    session_factory = async_sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)

    async def override_get_db():
        async with session_factory() as session:
            yield session

    app.dependency_overrides[get_db] = override_get_db

    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            res_create = await client.post(
                "/api/v1/workspaces",
                json={
                    "name": "Core Platform",
                    "description": "Backend + Frontend repos",
                    "repository_ids": [1, 2, 1],
                    "layout_mode": "split",
                    "settings": {"theme": "telemetry"},
                },
            )
            assert res_create.status_code == 201
            ws = res_create.json()
            assert ws["name"] == "Core Platform"
            assert ws["repository_ids"] == [1, 2]
            assert ws["active_repository_id"] == 1
            assert ws["layout_mode"] == "split"

            ws_id = ws["id"]
            res_patch = await client.patch(
                f"/api/v1/workspaces/{ws_id}",
                json={"active_repository_id": 2, "layout_mode": "standard"},
            )
            assert res_patch.status_code == 200
            assert res_patch.json()["active_repository_id"] == 2
            assert res_patch.json()["layout_mode"] == "standard"

            res_backup = await client.get(f"/api/v1/workspaces/{ws_id}/backup")
            assert res_backup.status_code == 200
            backup = res_backup.json()
            assert backup["schema_version"] == "1.0"
            assert backup["workspace"]["name"] == "Core Platform"

            res_restore = await client.post(
                "/api/v1/workspaces/restore",
                json={
                    "name": "Core Platform (Restored)",
                    "description": backup["workspace"]["description"],
                    "repository_ids": backup["workspace"]["repository_ids"],
                    "active_repository_id": backup["workspace"]["active_repository_id"],
                    "layout_mode": backup["workspace"]["layout_mode"],
                    "settings": backup["workspace"]["settings"],
                },
            )
            assert res_restore.status_code == 201
            assert res_restore.json()["name"] == "Core Platform (Restored)"

            res_list = await client.get("/api/v1/workspaces")
            assert res_list.status_code == 200
            assert len(res_list.json()) == 2

            res_del = await client.delete(f"/api/v1/workspaces/{ws_id}")
            assert res_del.status_code == 204
    finally:
        app.dependency_overrides.clear()
        await engine.dispose()
