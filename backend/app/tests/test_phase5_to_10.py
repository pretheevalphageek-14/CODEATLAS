"""Comprehensive tests for Phases 05–10: Assistant, Architecture, Bugs, Reviews, Security, Docs, Analytics, and Hardening."""

from unittest.mock import AsyncMock, patch

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.main import app
from app.models.intelligence import CodeChunk, FileDependency, RepositoryFile
from app.models.repository import Repository
from app.services.review_service import verify_github_webhook_signature


async def _seed_sample_repo(db_session: AsyncSession) -> Repository:
    repo = Repository(
        owner="octocat",
        name="codeatlas-sample",
        full_name="octocat/codeatlas-sample",
        html_url="https://github.com/octocat/codeatlas-sample",
        default_branch="main",
        selected_branch="main",
        is_private=False,
    )
    db_session.add(repo)
    await db_session.flush()

    f1 = RepositoryFile(
        repository_id=repo.id,
        file_path="app/a.py",
        language="Python",
        blob_sha="sha-a",
        size_bytes=200,
        line_count=15,
    )
    f2 = RepositoryFile(
        repository_id=repo.id,
        file_path="app/b.py",
        language="Python",
        blob_sha="sha-b",
        size_bytes=180,
        line_count=12,
    )
    db_session.add_all([f1, f2])
    await db_session.flush()

    c1 = CodeChunk(
        repository_id=repo.id,
        file_id=f1.id,
        file_path="app/a.py",
        language="Python",
        symbol_name="process_data",
        symbol_type="function",
        start_line=1,
        end_line=10,
        content=(
            "def process_data(items=[]):\n"
            "    try:\n"
            "        return eval('1+1')\n"
            "    except:\n"
            "        return 0"
        ),
    )
    c2 = CodeChunk(
        repository_id=repo.id,
        file_id=f2.id,
        file_path="app/b.py",
        language="Python",
        symbol_name="connect_aws",
        symbol_type="function",
        start_line=1,
        end_line=5,
        content='AWS_KEY = "AKIA1234567890ABCDEF"\ndef connect_aws():\n    return True',
    )
    # Circular dependency a -> b -> a
    d1 = FileDependency(
        repository_id=repo.id,
        source_file_id=f1.id,
        source_path="app/a.py",
        target_module="app.b",
        dependency_type="import",
        is_internal=True,
    )
    d2 = FileDependency(
        repository_id=repo.id,
        source_file_id=f2.id,
        source_path="app/b.py",
        target_module="app.a",
        dependency_type="import",
        is_internal=True,
    )
    db_session.add_all([c1, c2, d1, d2])
    await db_session.commit()
    return repo


@pytest.mark.asyncio
async def test_phase5_ai_assistant_conversation_and_citations(
    async_client: AsyncClient, db_session: AsyncSession
) -> None:
    repo = await _seed_sample_repo(db_session)

    conv_res = await async_client.post(
        "/api/v1/assistant/conversations",
        json={"repository_id": repo.id, "title": "Architecture Q&A"},
    )
    assert conv_res.status_code == 201
    conv_id = conv_res.json()["id"]

    # Without OPENAI_API_KEY, returns 503 honestly
    app.dependency_overrides[get_settings] = lambda: Settings(openai_api_key="")
    try:
        err_res = await async_client.post(
            f"/api/v1/assistant/conversations/{conv_id}/messages",
            json={"question": "How does process_data work?"},
        )
        assert err_res.status_code == 503
    finally:
        app.dependency_overrides.pop(get_settings, None)

    # With mocked OpenAI response, saves message + citations
    app.dependency_overrides[get_settings] = lambda: Settings(openai_api_key="sk-test")
    try:
        with (
            patch(
                "app.services.retrieval_service.is_qdrant_reachable",
                new=AsyncMock(return_value=False),
            ),
            patch(
                "app.api.v1.assistant.generate_grounded_answer",
                new=AsyncMock(
                    return_value=(
                        "Found `process_data` in `app/a.py:1-10`.",
                        [],
                        ["What does connect_aws do?"],
                    )
                ),
            ),
        ):
            msg_res = await async_client.post(
                f"/api/v1/assistant/conversations/{conv_id}/messages",
                json={"question": "How does process_data work?"},
            )
        assert msg_res.status_code == 200
        assert "process_data" in msg_res.json()["content"]
    finally:
        app.dependency_overrides.pop(get_settings, None)


@pytest.mark.asyncio
async def test_phase6_architecture_graph_and_cycles(
    async_client: AsyncClient, db_session: AsyncSession
) -> None:
    repo = await _seed_sample_repo(db_session)
    res = await async_client.get(f"/api/v1/repositories/{repo.id}/architecture")
    assert res.status_code == 200
    data = res.json()
    assert len(data["nodes"]) == 2
    assert len(data["edges"]) == 2
    assert len(data["circular_dependencies"]) >= 1


@pytest.mark.asyncio
async def test_phase7_bugs_and_pr_reviews(
    async_client: AsyncClient, db_session: AsyncSession
) -> None:
    repo = await _seed_sample_repo(db_session)

    # Bug scan
    bug_res = await async_client.post(f"/api/v1/repositories/{repo.id}/bugs/scan")
    assert bug_res.status_code == 200
    rules = {b["rule_id"] for b in bug_res.json()}
    assert "PY-MUTABLE-DEFAULT" in rules
    assert "PY-BARE-EXCEPT" in rules
    assert "GEN-EVAL" in rules

    # PR review with mocked GitHub API
    mock_pr = {"number": 7, "title": "Fix eval", "user": {"login": "dev"}}
    mock_files = [
        {"filename": "app/a.py", "additions": 10, "deletions": 2, "patch": "+except:\n"}
    ]
    with (
        patch(
            "app.services.github_service.GitHubService.get_pull_request",
            new=AsyncMock(return_value=mock_pr),
        ),
        patch(
            "app.services.github_service.GitHubService.list_pull_request_files",
            new=AsyncMock(return_value=mock_files),
        ),
    ):
        rev_res = await async_client.post(
            f"/api/v1/repositories/{repo.id}/reviews/analyze",
            json={"pr_number": 7},
        )
    assert rev_res.status_code == 200
    assert rev_res.json()["risk_level"] == "medium"

    # Webhook signature check
    assert verify_github_webhook_signature(b"{}", "sha256=bad", "secret") is False


@pytest.mark.asyncio
async def test_phase8_to_10_security_docs_analytics_and_headers(
    async_client: AsyncClient, db_session: AsyncSession
) -> None:
    repo = await _seed_sample_repo(db_session)

    # Security scan
    sec_res = await async_client.post(f"/api/v1/repositories/{repo.id}/security/scan")
    assert sec_res.status_code == 200
    titles = {s["title"] for s in sec_res.json()}
    assert "Potential AWS Access Key ID" in titles
    assert sec_res.headers.get("x-content-type-options") == "nosniff"

    # Documentation generator
    doc_res = await async_client.post(
        f"/api/v1/repositories/{repo.id}/documentation/generate",
        json={"doc_type": "readme"},
    )
    assert doc_res.status_code == 200
    assert "codeatlas-sample" in doc_res.json()["content_markdown"]

    # Bug scan + Analytics
    await async_client.post(f"/api/v1/repositories/{repo.id}/bugs/scan")
    analytics_res = await async_client.get(
        f"/api/v1/repositories/{repo.id}/analytics"
    )
    assert analytics_res.status_code == 200
    a_data = analytics_res.json()
    assert a_data["indexed_files"] == 2
    assert a_data["circular_dependencies_count"] >= 1
    assert 0 <= a_data["health_score"] < 100
