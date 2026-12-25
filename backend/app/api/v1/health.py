"""Health check API routes."""

from fastapi import APIRouter, Depends
from app.core.config import Settings, get_settings
from app.schemas.health import HealthResponse
from app.services.health_service import get_system_health

router = APIRouter(tags=["Health"])


@router.get("/health", response_model=HealthResponse, summary="System health check")
async def health_check(settings: Settings = Depends(get_settings)) -> HealthResponse:
    """Return API health status, version, environment, and dependency configuration."""
    return get_system_health(settings)
