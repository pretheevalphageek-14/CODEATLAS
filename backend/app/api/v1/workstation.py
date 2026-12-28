"""Unified Workstation Intelligence API routes (Stages 2-11)."""

from typing import Dict, List, Optional

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_optional_user_id
from app.database.session import get_db
from app.services.code_quality_intel_service import (
    detect_dead_symbols,
    detect_duplicate_chunks,
    get_index_versions,
)
from app.services.domain_intel_service import (
    compare_repositories,
    get_api_explorer_data,
    get_codebase_history,
    get_database_intelligence,
)
from app.services.performance_service import (
    analyze_performance_and_queries,
    explain_stack_trace,
)
from app.services.repository_service import get_accessible_repository
from app.services.workstation_intel_service import (
    generate_changelog_from_reviews,
    scan_supply_chain,
    simulate_architecture_change,
    suggest_commit_message,
)

router = APIRouter(tags=["Workstation Intelligence"])


class StackTraceRequest(BaseModel):
    stack_trace: str


class ArchitectureSimulationRequest(BaseModel):
    add_edges: List[Dict[str, str]] = []
    remove_edges: List[Dict[str, str]] = []


class CommitMessageRequest(BaseModel):
    diff_text: str


@router.get("/repositories/{repo_id}/code-intelligence/duplicates")
async def get_duplicates(
    repo_id: int,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, object]:
    repo = await get_accessible_repository(db, repo_id, user_id)
    return await detect_duplicate_chunks(db, repo.id)


@router.get("/repositories/{repo_id}/code-intelligence/dead-code")
async def get_dead_code(
    repo_id: int,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, object]:
    repo = await get_accessible_repository(db, repo_id, user_id)
    return await detect_dead_symbols(db, repo.id)


@router.get("/repositories/{repo_id}/code-intelligence/index-versions")
async def get_repo_index_versions(
    repo_id: int,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, object]:
    repo = await get_accessible_repository(db, repo_id, user_id)
    return await get_index_versions(db, repo.id)


@router.get("/repositories/{repo_id}/performance/analyze")
async def analyze_performance(
    repo_id: int,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, object]:
    repo = await get_accessible_repository(db, repo_id, user_id)
    return await analyze_performance_and_queries(db, repo.id)


@router.post("/repositories/{repo_id}/assistant/explain-stack-trace")
async def stack_trace_explainer(
    repo_id: int,
    payload: StackTraceRequest,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, object]:
    repo = await get_accessible_repository(db, repo_id, user_id)
    return await explain_stack_trace(db, repo.id, payload.stack_trace)


@router.get("/repositories/{repo_id}/security/supply-chain")
async def supply_chain_scan(
    repo_id: int,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, object]:
    repo = await get_accessible_repository(db, repo_id, user_id)
    return await scan_supply_chain(db, repo.id)


@router.post("/repositories/{repo_id}/architecture/simulate")
async def simulate_architecture(
    repo_id: int,
    payload: ArchitectureSimulationRequest,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, object]:
    repo = await get_accessible_repository(db, repo_id, user_id)
    return await simulate_architecture_change(
        db, repo.id, payload.add_edges, payload.remove_edges
    )


@router.post("/repositories/{repo_id}/git/commit-message")
async def generate_commit_msg(
    repo_id: int,
    payload: CommitMessageRequest,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, str]:
    await get_accessible_repository(db, repo_id, user_id)
    return await suggest_commit_message(payload.diff_text)


@router.get("/repositories/{repo_id}/git/changelog")
async def get_git_changelog(
    repo_id: int,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, object]:
    repo = await get_accessible_repository(db, repo_id, user_id)
    return await generate_changelog_from_reviews(db, repo.id)


@router.get("/repositories/{repo_id}/api-explorer")
async def api_explorer(
    repo_id: int,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, object]:
    repo = await get_accessible_repository(db, repo_id, user_id)
    return await get_api_explorer_data(db, repo.id)


@router.get("/repositories/{repo_id}/database-intelligence")
async def database_intelligence(
    repo_id: int,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, object]:
    repo = await get_accessible_repository(db, repo_id, user_id)
    return await get_database_intelligence(db, repo.id)


@router.get("/repositories/{repo_id}/history")
async def codebase_history(
    repo_id: int,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, object]:
    repo = await get_accessible_repository(db, repo_id, user_id)
    return await get_codebase_history(db, repo.id)


@router.get("/compare")
async def compare_two_repositories(
    repo_a: int = Query(...),
    repo_b: int = Query(...),
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, object]:
    a = await get_accessible_repository(db, repo_a, user_id)
    b = await get_accessible_repository(db, repo_b, user_id)
    return await compare_repositories(db, a, b)
