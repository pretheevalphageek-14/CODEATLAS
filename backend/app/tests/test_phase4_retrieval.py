"""Tests for Phase 04: AI status, embeddings sync, and hybrid retrieval."""

from unittest.mock import AsyncMock, patch

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.main import app
from app.models.intelligence import CodeChunk, FileDependency, RepositoryFile
from app.models.repository import Repository


@pytest.mark.asyncio
async def test_ai_status_endpoint(async_client: AsyncClient) -> None:
    with patch(
        "app.api.v1.retrieval.is_qdrant_reachable",
        new=AsyncMock(return_value=False),
    ):
        res = await async_client.get("/api/v1/ai/status")
    assert res.status_code == 200
    data = res.json()
    assert data["qdrant_collection"] == "repository_code_embeddings"
    assert data["qdrant_reachable"] is False


@pytest.mark.asyncio
async def test_hybrid_retrieval_keyword_and_dependency_expansion(
    async_client: AsyncClient, db_session: AsyncSession
) -> None:
    repo = Repository(
        owner="octocat",
        name="atlas",
        full_name="octocat/atlas",
        html_url="https://github.com/octocat/atlas",
        default_branch="main",
        selected_branch="main",
        is_private=False,
    )
    db_session.add(repo)
    await db_session.flush()

    f1 = RepositoryFile(
        repository_id=repo.id,
        file_path="app/services/auth_service.py",
        language="Python",
        blob_sha="sha1",
        size_bytes=200,
        line_count=12,
    )
    f2 = RepositoryFile(
        repository_id=repo.id,
        file_path="app/core/jwt_utils.py",
        language="Python",
        blob_sha="sha2",
        size_bytes=150,
        line_count=8,
    )
    db_session.add_all([f1, f2])
    await db_session.flush()

    c1 = CodeChunk(
        repository_id=repo.id,
        file_id=f1.id,
        file_path=f1.file_path,
        language="Python",
        symbol_name="authenticate_user",
        symbol_type="function",
        start_line=1,
        end_line=10,
        content="def authenticate_user(token: str) -> bool:\n    return verify_jwt(token)",
    )
    c2 = CodeChunk(
        repository_id=repo.id,
        file_id=f2.id,
        file_path=f2.file_path,
        language="Python",
        symbol_name="verify_jwt",
        symbol_type="function",
        start_line=1,
        end_line=6,
        content="def verify_jwt(token: str) -> bool:\n    return len(token) > 10",
    )
    dep = FileDependency(
        repository_id=repo.id,
        source_file_id=f1.id,
        source_path=f1.file_path,
        target_module="app.core.jwt_utils",
        dependency_type="from_import",
        is_internal=True,
    )
    db_session.add_all([c1, c2, dep])
    await db_session.commit()

    # 1. Keyword-only retrieval when OpenAI/Qdrant are not configured
    with patch(
        "app.services.retrieval_service.is_qdrant_reachable",
        new=AsyncMock(return_value=False),
    ):
        res = await async_client.post(
            f"/api/v1/repositories/{repo.id}/retrieve",
            json={"query": "authenticate_user", "top_k": 5, "include_dependencies": True},
        )
    assert res.status_code == 200
    payload = res.json()
    assert payload["mode"] == "keyword_only"
    assert len(payload["results"]) >= 2
    sources = {r["symbol_name"]: r["retrieval_source"] for r in payload["results"]}
    assert sources["authenticate_user"] == "keyword"
    assert sources["verify_jwt"] == "dependency"
    assert "app/services/auth_service.py:1-10" in payload["context_text"]

    # 2. Hybrid retrieval when OpenAI + Qdrant are mocked as active
    app.dependency_overrides[get_settings] = lambda: Settings(
        openai_api_key="sk-test-key"
    )
    try:
        with (
            patch(
                "app.services.retrieval_service.is_qdrant_reachable",
                new=AsyncMock(return_value=True),
            ),
            patch(
                "app.services.retrieval_service.embed_texts",
                new=AsyncMock(return_value=[[0.1] * 1536]),
            ),
            patch(
                "app.services.retrieval_service.search_repository_vectors",
                new=AsyncMock(return_value=[{"chunk_id": c1.id, "score": 0.94}]),
            ),
        ):
            hybrid_res = await async_client.post(
                f"/api/v1/repositories/{repo.id}/retrieve",
                json={"query": "authenticate_user", "top_k": 5},
            )
        assert hybrid_res.status_code == 200
        hybrid_data = hybrid_res.json()
        assert hybrid_data["mode"] == "hybrid"
        assert hybrid_data["results"][0]["retrieval_source"] == "hybrid"
    finally:
        app.dependency_overrides.pop(get_settings, None)
