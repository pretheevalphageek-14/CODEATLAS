"""API v1 router aggregating all versioned endpoints."""

from fastapi import APIRouter
from app.api.v1.agents import router as agents_router
from app.api.v1.analysis import router as analysis_router
from app.api.v1.analytics import router as analytics_router
from app.api.v1.architecture import router as architecture_router
from app.api.v1.assistant import router as assistant_router
from app.api.v1.auth import router as auth_router
from app.api.v1.behavioral import router as behavioral_router
from app.api.v1.documentation import router as documentation_router
from app.api.v1.health import router as health_router
from app.api.v1.indexing import router as indexing_router
from app.api.v1.knowledge_graph import router as knowledge_graph_router
from app.api.v1.local_projects import router as local_projects_router
from app.api.v1.repositories import router as repositories_router
from app.api.v1.retrieval import router as retrieval_router
from app.api.v1.reverse_engineering import router as reverse_engineering_router
from app.api.v1.reviews import router as reviews_router
from app.api.v1.security import router as security_router
from app.api.v1.testing_refactor import router as testing_refactor_router
from app.api.v1.workspaces import router as workspaces_router
from app.api.v1.workstation import router as workstation_router

api_v1_router = APIRouter(prefix="/api/v1")
api_v1_router.include_router(health_router)
api_v1_router.include_router(workspaces_router)
api_v1_router.include_router(workstation_router)
api_v1_router.include_router(auth_router)
api_v1_router.include_router(repositories_router)
api_v1_router.include_router(indexing_router)
api_v1_router.include_router(knowledge_graph_router)
api_v1_router.include_router(local_projects_router)
api_v1_router.include_router(retrieval_router)
api_v1_router.include_router(assistant_router)
api_v1_router.include_router(architecture_router)
api_v1_router.include_router(reverse_engineering_router)
api_v1_router.include_router(behavioral_router)
api_v1_router.include_router(agents_router)
api_v1_router.include_router(analysis_router)
api_v1_router.include_router(reviews_router)
api_v1_router.include_router(security_router)
api_v1_router.include_router(documentation_router)
api_v1_router.include_router(testing_refactor_router)
api_v1_router.include_router(analytics_router)
