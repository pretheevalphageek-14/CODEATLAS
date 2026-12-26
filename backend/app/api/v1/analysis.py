"""Bug detection endpoints."""

from typing import List, Optional

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_optional_user_id
from app.database.session import get_db
from app.models.analysis import AnalysisFinding
from app.schemas.analysis import BugFindingOut
from app.services.bug_detection_service import run_bug_scan
from app.services.repository_service import get_accessible_repository

router = APIRouter(tags=["Bug Detection"])


@router.post("/repositories/{repo_id}/bugs/scan", response_model=List[BugFindingOut])
async def scan_repository_bugs(
    repo_id: int,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> List[BugFindingOut]:
    """Run static bug analysis on an indexed repository."""
    repo = await get_accessible_repository(db, repo_id, user_id)
    findings = await run_bug_scan(db, repo.id)
    return [BugFindingOut.model_validate(f, from_attributes=True) for f in findings]


@router.get("/repositories/{repo_id}/bugs", response_model=List[BugFindingOut])
async def list_repository_bugs(
    repo_id: int,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> List[BugFindingOut]:
    """List stored bug findings for a repository."""
    repo = await get_accessible_repository(db, repo_id, user_id)
    rows = (
        await db.execute(
            select(AnalysisFinding)
            .where(AnalysisFinding.repository_id == repo.id)
            .order_by(AnalysisFinding.created_at.desc())
        )
    ).scalars().all()
    return [BugFindingOut.model_validate(f, from_attributes=True) for f in rows]
