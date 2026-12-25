"""Health check business logic without fabricated dependency states."""

from datetime import datetime, timezone
from app.core.config import Settings
from app.schemas.health import HealthResponse, ServiceCheck


def get_system_health(settings: Settings) -> HealthResponse:
    """Return real configuration and runtime status for the API and dependencies.

    In Phase 01, external infrastructure (PostgreSQL, Redis, Qdrant) is reported
    honestly based on configuration presence rather than fabricated live checks.
    """
    dependencies = {
        "postgresql": ServiceCheck(
            status="configured" if settings.database_url else "unconfigured",
            detail="Database URL configured (live connection check added in Phase 02)"
            if settings.database_url
            else "DATABASE_URL not set",
        ),
        "redis": ServiceCheck(
            status="configured" if settings.redis_url else "unconfigured",
            detail="Redis URL configured" if settings.redis_url else "REDIS_URL not set",
        ),
        "qdrant": ServiceCheck(
            status="configured" if settings.qdrant_url else "unconfigured",
            detail="Qdrant URL configured (vector indexing added in Phase 04)"
            if settings.qdrant_url
            else "QDRANT_URL not set",
        ),
    }

    return HealthResponse(
        status="healthy",
        service=f"{settings.app_name} API",
        version=settings.app_version,
        environment=settings.app_env,
        phase="01-foundation",
        timestamp=datetime.now(timezone.utc),
        dependencies=dependencies,
    )
