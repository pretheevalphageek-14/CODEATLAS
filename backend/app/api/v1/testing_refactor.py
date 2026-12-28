"""Automated Testing and Safe Refactoring API endpoints."""

from typing import Optional

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_optional_user_id
from app.database.session import get_db
from app.schemas.testing_refactor import (
    GeneratedTestResponse,
    GenerateTestRequest,
    RefactoringPlanResponse,
    TestGapOverviewResponse,
)
from app.services.repository_service import get_accessible_repository
from app.services.testing_refactor_service import (
    analyze_test_gaps,
    build_refactoring_plan,
    generate_test_skeleton,
)

router = APIRouter(tags=["Testing & Refactoring"])


@router.get(
    "/repositories/{repo_id}/testing/gaps",
    response_model=TestGapOverviewResponse,
)
async def get_test_gaps(
    repo_id: int,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> TestGapOverviewResponse:
    """Identify source files without matching test files."""
    repo = await get_accessible_repository(db, repo_id, user_id)
    return await analyze_test_gaps(db, repo)


@router.post(
    "/repositories/{repo_id}/testing/generate",
    response_model=GeneratedTestResponse,
)
async def generate_tests(
    repo_id: int,
    payload: GenerateTestRequest,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> GeneratedTestResponse:
    """Generate a grounded unit test skeleton for a source file."""
    repo = await get_accessible_repository(db, repo_id, user_id)
    return await generate_test_skeleton(db, repo, payload.file_path)


@router.get(
    "/repositories/{repo_id}/refactoring/plan",
    response_model=RefactoringPlanResponse,
)
async def get_refactoring_plan(
    repo_id: int,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> RefactoringPlanResponse:
    """Compute safe refactoring opportunities grounded in AST & KG metrics."""
    repo = await get_accessible_repository(db, repo_id, user_id)
    return await build_refactoring_plan(db, repo)
