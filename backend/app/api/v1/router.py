"""API v1 router aggregating all versioned endpoints."""

from fastapi import APIRouter
from app.api.v1.auth import router as auth_router
from app.api.v1.health import router as health_router
from app.api.v1.indexing import router as indexing_router
from app.api.v1.repositories import router as repositories_router
from app.api.v1.retrieval import router as retrieval_router

api_v1_router = APIRouter(prefix="/api/v1")
api_v1_router.include_router(health_router)
api_v1_router.include_router(auth_router)
api_v1_router.include_router(repositories_router)
api_v1_router.include_router(indexing_router)
api_v1_router.include_router(retrieval_router)
