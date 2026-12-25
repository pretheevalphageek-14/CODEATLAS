"""Pytest configuration and shared fixtures for CODEATLAS backend."""

import pytest
from httpx import ASGITransport, AsyncClient
from app.main import app


@pytest.fixture
async def async_client() -> AsyncClient:
    """Provide an async HTTPX test client against the FastAPI app."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        yield client
