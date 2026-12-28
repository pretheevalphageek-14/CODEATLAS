"""Tests for Phase 14 Platform Optimization, OpenAPI Integrity, and Deployment Readiness."""

import pytest
from httpx import ASGITransport, AsyncClient

from app.main import app


@pytest.mark.asyncio
async def test_openapi_and_all_codeatlas_2_routers_registered():
    schema = app.openapi()
    paths = set(schema.get("paths", {}).keys())

    expected_prefixes = [
        "/api/v1/health",
        "/api/v1/repositories",
        "/api/v1/repositories/{repo_id}/knowledge-graph",
        "/api/v1/repositories/{repo_id}/architecture/levels",
        "/api/v1/repositories/{repo_id}/reverse-engineering/scan",
        "/api/v1/repositories/{repo_id}/behavioral/overview",
        "/api/v1/assistant/conversations",
        "/api/v1/repositories/{repo_id}/agents/run",
        "/api/v1/repositories/{repo_id}/reviews/analyze-diff",
        "/api/v1/repositories/{repo_id}/bugs/debug-context",
        "/api/v1/repositories/{repo_id}/testing/gaps",
        "/api/v1/repositories/{repo_id}/refactoring/plan",
        "/api/v1/repositories/{repo_id}/security/overview",
        "/api/v1/repositories/{repo_id}/analytics/coupling",
        "/api/v1/repositories/{repo_id}/documentation/generate",
        "/api/v1/repositories/{repo_id}/github/status",
    ]
    for expected in expected_prefixes:
        assert expected in paths, f"Missing expected CODEATLAS 2.0 route: {expected}"

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        res = await client.get("/api/v1/health")
        assert res.status_code == 200
        assert res.headers.get("x-content-type-options") == "nosniff"
        assert res.headers.get("x-frame-options") == "DENY"
