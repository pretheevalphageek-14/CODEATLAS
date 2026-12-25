"""Tests for CODEATLAS health endpoints."""

import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_root_health_returns_healthy(async_client: AsyncClient) -> None:
    response = await async_client.get("/health")
    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "healthy"
    assert payload["service"] == "CODEATLAS API"
    assert payload["phase"] == "01-foundation"
    assert "dependencies" in payload
    assert set(payload["dependencies"].keys()) == {"postgresql", "redis", "qdrant"}


@pytest.mark.asyncio
async def test_api_v1_health_returns_healthy(async_client: AsyncClient) -> None:
    response = await async_client.get("/api/v1/health")
    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "healthy"
    assert payload["version"] == "0.1.0"
    for dep in payload["dependencies"].values():
        assert dep["status"] in {"configured", "unconfigured", "reachable", "unreachable"}
        assert isinstance(dep["detail"], str)
