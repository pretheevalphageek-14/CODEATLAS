"""Comprehensive tests for CODEATLAS Workstation Stages 2-12."""

import json
import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.database.session import Base, get_db
from app.main import app
from app.models.intelligence import CodeChunk, FileDependency, IndexingJob, RepositoryFile
from app.models.knowledge_graph import KGEdge, KGNode
from app.models.repository import Repository
from app.models.reverse_engineering import ReverseEngineeringReport


@pytest.mark.asyncio
async def test_workstation_stages_2_to_12_endpoints():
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
            repo_a = Repository(
                name="svc-a",
                full_name="org/svc-a",
                owner="org",
                html_url="https://github.com/org/svc-a",
                default_branch="main",
                is_private=False,
            )
            repo_b = Repository(
                name="svc-b",
                full_name="org/svc-b",
                owner="org",
                html_url="https://github.com/org/svc-b",
                default_branch="main",
                is_private=False,
            )
            session.add_all([repo_a, repo_b])
            await session.flush()

            f1 = RepositoryFile(
                repository_id=repo_a.id,
                file_path="app/orders.py",
                language="Python",
                blob_sha="s1",
                size_bytes=500,
                line_count=45,
            )
            f2 = RepositoryFile(
                repository_id=repo_a.id,
                file_path="app/billing.py",
                language="Python",
                blob_sha="s2",
                size_bytes=500,
                line_count=45,
            )
            session.add_all([f1, f2])
            await session.flush()

            dup_body = (
                "async def process_items(items):\n"
                "    for item in items:\n"
                "        db.execute('SELECT 1')\n"
                "        requests.get('https://example.com')\n"
                "    return items.all()\n"
            )
            session.add_all(
                [
                    CodeChunk(
                        repository_id=repo_a.id,
                        file_id=f1.id,
                        file_path="app/orders.py",
                        language="Python",
                        symbol_name="process_items",
                        symbol_type="function",
                        start_line=10,
                        end_line=18,
                        content=dup_body,
                    ),
                    CodeChunk(
                        repository_id=repo_a.id,
                        file_id=f2.id,
                        file_path="app/billing.py",
                        language="Python",
                        symbol_name="process_items_copy",
                        symbol_type="function",
                        start_line=10,
                        end_line=18,
                        content=dup_body,
                    ),
                    FileDependency(
                        repository_id=repo_a.id,
                        source_file_id=f1.id,
                        source_path="app/orders.py",
                        target_module="requests",
                        dependency_type="import",
                        is_internal=False,
                    ),
                    KGNode(
                        repository_id=repo_a.id,
                        node_key="symbol:app/orders.py::unused_helper",
                        node_type="symbol",
                        name="unused_helper",
                        file_path="app/orders.py",
                        start_line=30,
                    ),
                    KGEdge(
                        repository_id=repo_a.id,
                        source_key="file:app/orders.py",
                        target_key="file:app/billing.py",
                        edge_type="IMPORTS",
                    ),
                    IndexingJob(
                        repository_id=repo_a.id,
                        branch="main",
                        status="completed",
                        incremental=True,
                        processed_files=2,
                        chunks_created=2,
                    ),
                    ReverseEngineeringReport(
                        repository_id=repo_a.id,
                        scan_mode="deep_analysis",
                        status="completed",
                        summary="Deep scan",
                        api_endpoints_json=json.dumps(
                            [{"method": "GET", "path": "/orders", "handler": "list_orders", "file_path": "app/orders.py", "line_number": 5, "framework": "FastAPI"}]
                        ),
                        database_models_json=json.dumps(
                            [{"model_name": "Order", "table_name": "orders", "orm": "SQLAlchemy", "file_path": "app/orders.py", "line_number": 1, "fields": ["id"]}]
                        ),
                    ),
                ]
            )
            await session.commit()
            ra_id, rb_id = repo_a.id, repo_b.id

        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            # Stage 2: Duplicates, Dead Code, Index Versions
            assert len((await client.get(f"/api/v1/repositories/{ra_id}/code-intelligence/duplicates")).json()["duplicate_groups"]) == 1
            assert len((await client.get(f"/api/v1/repositories/{ra_id}/code-intelligence/dead-code")).json()["dead_symbol_candidates"]) == 1
            assert len((await client.get(f"/api/v1/repositories/{ra_id}/code-intelligence/index-versions")).json()["versions"]) == 1

            # Stage 3 & 9: Performance + Stack Trace Explainer
            perf = (await client.get(f"/api/v1/repositories/{ra_id}/performance/analyze")).json()
            assert perf["total_findings"] >= 2

            trace = (
                await client.post(
                    f"/api/v1/repositories/{ra_id}/assistant/explain-stack-trace",
                    json={"stack_trace": 'File "app/orders.py", line 12, in process_items'},
                )
            ).json()
            assert trace["parsed_frame_count"] == 1
            assert trace["frames"][0]["symbol_name"] == "process_items"

            # Stage 4, 6, 7: Supply Chain, Arch Simulator, Git Commit & Changelog
            sc = (await client.get(f"/api/v1/repositories/{ra_id}/security/supply-chain")).json()
            assert "requests" in sc["external_packages"]

            sim = (
                await client.post(
                    f"/api/v1/repositories/{ra_id}/architecture/simulate",
                    json={"add_edges": [{"source": "file:app/billing.py", "target": "file:app/orders.py"}], "remove_edges": []},
                )
            ).json()
            assert sim["hypothetical"] is True
            assert sim["simulated_cycle_count"] == 1

            cm = (
                await client.post(
                    f"/api/v1/repositories/{ra_id}/git/commit-message",
                    json={"diff_text": "+++ b/app/orders.py\n+fix bug"},
                )
            ).json()
            assert "fix(app):" in cm["commit_message"]
            assert (await client.get(f"/api/v1/repositories/{ra_id}/git/changelog")).status_code == 200

            # Stage 8 & 11: API Explorer, DB Intelligence, History, Compare
            api_exp = (await client.get(f"/api/v1/repositories/{ra_id}/api-explorer")).json()
            assert api_exp["endpoint_count"] == 1
            assert "/orders" in api_exp["openapi_spec"]["paths"]

            db_intel = (await client.get(f"/api/v1/repositories/{ra_id}/database-intelligence")).json()
            assert db_intel["model_count"] == 1

            hist = (await client.get(f"/api/v1/repositories/{ra_id}/history")).json()
            assert len(hist["events"]) >= 2

            cmp_res = (await client.get(f"/api/v1/compare?repo_a={ra_id}&repo_b={rb_id}")).json()
            assert cmp_res["repository_a"]["indexed_files"] == 2
            assert cmp_res["repository_b"]["indexed_files"] == 0

            # Stage 10: Agent Approval Checkpoint & Token Tracking
            agent_run = (
                await client.post(
                    f"/api/v1/repositories/{ra_id}/agents/run",
                    json={"agent_role": "performance_specialist", "goal": "Audit process_items"},
                )
            ).json()
            assert agent_run["estimated_tokens"] > 0
            assert agent_run["approval_status"] == "pending_approval"

            approved = (
                await client.post(
                    f"/api/v1/repositories/{ra_id}/agents/runs/{agent_run['id']}/approve",
                    json={"decision": "approved"},
                )
            ).json()
            assert approved["approval_status"] == "approved"
    finally:
        app.dependency_overrides.clear()
        await engine.dispose()
