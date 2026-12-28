"""Autonomous AI Agent System API endpoints."""

from typing import List, Optional

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.security import get_optional_user_id
from app.database.session import get_db
from app.schemas.agent import AgentApprovalRequest, AgentRunRequest, AgentRunResponse
from app.services.agent_service import (
    execute_agent_run,
    list_agent_runs,
    review_agent_run_approval,
)
from app.services.repository_service import get_accessible_repository

router = APIRouter(tags=["Autonomous Agents"])


@router.post(
    "/repositories/{repo_id}/agents/run",
    response_model=AgentRunResponse,
)
async def run_agent(
    repo_id: int,
    payload: AgentRunRequest,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> AgentRunResponse:
    """Launch a sandboxed autonomous engineering agent over a repository."""
    repo = await get_accessible_repository(db, repo_id, user_id)
    return await execute_agent_run(
        db=db,
        repo=repo,
        agent_role=payload.agent_role,
        goal=payload.goal,
        max_steps=payload.max_steps,
        settings=settings,
    )


@router.get(
    "/repositories/{repo_id}/agents/runs",
    response_model=List[AgentRunResponse],
)
async def get_agent_runs(
    repo_id: int,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> List[AgentRunResponse]:
    """List past autonomous agent runs for a repository."""
    repo = await get_accessible_repository(db, repo_id, user_id)
    return await list_agent_runs(db, repo.id)


@router.post(
    "/repositories/{repo_id}/agents/runs/{run_id}/approve",
    response_model=AgentRunResponse,
)
async def approve_agent_run(
    repo_id: int,
    run_id: int,
    payload: AgentApprovalRequest,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> AgentRunResponse:
    """Explicit human approval checkpoint for proposed agent modifications."""
    repo = await get_accessible_repository(db, repo_id, user_id)
    return await review_agent_run_approval(db, repo.id, run_id, payload.decision)
