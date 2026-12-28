"""Tests for Phase 04 Reverse Engineering Studio."""

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.database.session import Base, get_db
from app.main import app
from app.models.intelligence import CodeChunk, FileDependency, RepositoryFile
from app.models.knowledge_graph import KGEdge, KGNode
from app.models.repository import Repository


@pytest.mark.asyncio
async def test_reverse_engineering_scan_modes():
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
            unindexed_repo = Repository(
                name="empty-repo",
                full_name="org/empty-repo",
                owner="org",
                html_url="https://github.com/org/empty-repo",
                default_branch="main",
                is_private=False,
            )
            repo = Repository(
                name="demo-api",
                full_name="org/demo-api",
                owner="org",
                html_url="https://github.com/org/demo-api",
                default_branch="main",
                is_private=False,
            )
            session.add_all([unindexed_repo, repo])
            await session.flush()

            f_main = RepositoryFile(
                repository_id=repo.id,
                file_path="app/main.py",
                language="Python",
                blob_sha="sha1",
                size_bytes=500,
                line_count=45,
            )
            f_api = RepositoryFile(
                repository_id=repo.id,
                file_path="app/api/users.py",
                language="Python",
                blob_sha="sha2",
                size_bytes=1200,
                line_count=60,
            )
            f_model = RepositoryFile(
                repository_id=repo.id,
                file_path="app/models/user.py",
                language="Python",
                blob_sha="sha3",
                size_bytes=900,
                line_count=420,
            )
            session.add_all([f_main, f_api, f_model])
            await session.flush()

            session.add_all(
                [
                    CodeChunk(
                        repository_id=repo.id,
                        file_id=f_api.id,
                        file_path="app/api/users.py",
                        language="Python",
                        symbol_name="list_users",
                        symbol_type="function",
                        start_line=10,
                        end_line=22,
                        content=(
                            'from fastapi import APIRouter\n'
                            'router = APIRouter()\n'
                            '@router.get("/users")\n'
                            'async def list_users():\n'
                            '    return []\n'
                        ),
                    ),
                    CodeChunk(
                        repository_id=repo.id,
                        file_id=f_model.id,
                        file_path="app/models/user.py",
                        language="Python",
                        symbol_name="User",
                        symbol_type="class",
                        start_line=5,
                        end_line=20,
                        content=(
                            'from sqlalchemy.orm import Mapped\n'
                            'class User(Base):\n'
                            '    __tablename__ = "users"\n'
                            '    id: Mapped[int]\n'
                            '    email: Mapped[str]\n'
                        ),
                    ),
                    FileDependency(
                        repository_id=repo.id,
                        source_file_id=f_main.id,
                        source_path="app/main.py",
                        target_module="app.api.users",
                        dependency_type="import",
                        is_internal=True,
                        resolved_path="app/api/users.py",
                    ),
                    FileDependency(
                        repository_id=repo.id,
                        source_file_id=f_api.id,
                        source_path="app/api/users.py",
                        target_module="app.models.user",
                        dependency_type="import",
                        is_internal=True,
                        resolved_path="app/models/user.py",
                    ),
                    FileDependency(
                        repository_id=repo.id,
                        source_file_id=f_model.id,
                        source_path="app/models/user.py",
                        target_module="app.api.users",
                        dependency_type="import",
                        is_internal=True,
                        resolved_path="app/api/users.py",
                    ),
                    KGNode(
                        repository_id=repo.id,
                        node_key="file:app/main.py",
                        node_type="file",
                        name="main.py",
                        file_path="app/main.py",
                        language="Python",
                    ),
                    KGNode(
                        repository_id=repo.id,
                        node_key="file:app/api/users.py",
                        node_type="file",
                        name="users.py",
                        file_path="app/api/users.py",
                        language="Python",
                    ),
                    KGEdge(
                        repository_id=repo.id,
                        source_key="file:app/main.py",
                        target_key="file:app/api/users.py",
                        edge_type="IMPORTS",
                    ),
                ]
            )
            await session.commit()
            unindexed_id = unindexed_repo.id
            repo_id = repo.id

        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            # 1. Unindexed repo returns honest needs_indexing status
            res_empty = await client.post(
                f"/api/v1/repositories/{unindexed_id}/reverse-engineering/scan",
                json={"scan_mode": "quick_scan"},
            )
            assert res_empty.status_code == 200
            assert res_empty.json()["status"] == "needs_indexing"

            # 2. Quick scan
            res_quick = await client.post(
                f"/api/v1/repositories/{repo_id}/reverse-engineering/scan",
                json={"scan_mode": "quick_scan"},
            )
            assert res_quick.status_code == 200
            quick_data = res_quick.json()
            assert quick_data["status"] == "completed"
            assert any(t["name"] == "Python" for t in quick_data["tech_stack"])
            assert "app/main.py" in quick_data["architecture"]["entry_points"]
            assert quick_data["api_endpoints"] == []

            # 3. Deep analysis
            res_deep = await client.post(
                f"/api/v1/repositories/{repo_id}/reverse-engineering/scan",
                json={"scan_mode": "deep_analysis"},
            )
            assert res_deep.status_code == 200
            deep_data = res_deep.json()
            assert any(ep["method"] == "GET" and ep["path"] == "/users" for ep in deep_data["api_endpoints"])
            assert any(m["model_name"] == "User" and m["table_name"] == "users" for m in deep_data["database_models"])

            # 4. Forensic analysis
            res_forensic = await client.post(
                f"/api/v1/repositories/{repo_id}/reverse-engineering/scan",
                json={"scan_mode": "forensic_analysis"},
            )
            assert res_forensic.status_code == 200
            forensic_data = res_forensic.json()
            assert len(forensic_data["execution_flows"]) >= 1
            assert any(f["category"] == "architecture" for f in forensic_data["forensic_findings"])
            assert any(f["category"] == "maintainability" for f in forensic_data["forensic_findings"])
            assert "CODEATLAS Reverse Engineering Dossier" in forensic_data["markdown_report"]

            # 5. List and detail endpoints
            res_list = await client.get(f"/api/v1/repositories/{repo_id}/reverse-engineering/reports")
            assert res_list.status_code == 200
            assert len(res_list.json()) == 3

            report_id = forensic_data["id"]
            res_detail = await client.get(
                f"/api/v1/repositories/{repo_id}/reverse-engineering/reports/{report_id}"
            )
            assert res_detail.status_code == 200
            assert res_detail.json()["scan_mode"] == "forensic_analysis"
    finally:
        app.dependency_overrides.clear()
        await engine.dispose()
