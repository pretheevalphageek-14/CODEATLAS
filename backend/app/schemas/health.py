"""Pydantic schemas for health check endpoints."""

from datetime import datetime
from typing import Dict, Literal
from pydantic import BaseModel, Field


class ServiceCheck(BaseModel):
    """Status of an individual infrastructure dependency."""

    status: Literal["configured", "unconfigured", "reachable", "unreachable"]
    detail: str


class HealthResponse(BaseModel):
    """Response model for system health endpoints."""

    status: Literal["healthy", "degraded"]
    service: str = Field(default="CODEATLAS API")
    version: str
    environment: str
    phase: str = Field(default="01-foundation")
    timestamp: datetime
    dependencies: Dict[str, ServiceCheck]
