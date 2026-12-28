"""Security intelligence API endpoints."""

from typing import List, Optional

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_optional_user_id
from app.database.session import get_db
from app.models.security_docs import SecurityFinding
from app.schemas.security_docs import SecurityCenterOverviewOut, SecurityFindingOut
from app.services.repository_service import get_accessible_repository
from app.services.security_service import (
    get_security_center_overview,
    run_security_scan,
)

router = APIRouter(tags=["Security Intelligence"])


@router.post(
    "/repositories/{repo_id}/security/scan",
    response_model=List[SecurityFindingOut],
)
async def scan_repository_security(
    repo_id: int,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> List[SecurityFindingOut]:
    """Scan an indexed repository for hardcoded secrets and insecure patterns."""
    repo = await get_accessible_repository(db, repo_id, user_id)
    findings = await run_security_scan(db, repo.id)
    return [SecurityFindingOut.model_validate(f, from_attributes=True) for f in findings]


@router.get(
    "/repositories/{repo_id}/security",
    response_model=List[SecurityFindingOut],
)
async def list_repository_security_findings(
    repo_id: int,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> List[SecurityFindingOut]:
    """List stored security findings for a repository."""
    repo = await get_accessible_repository(db, repo_id, user_id)
    rows = (
        await db.execute(
            select(SecurityFinding)
            .where(SecurityFinding.repository_id == repo.id)
            .order_by(SecurityFinding.created_at.desc())
        )
    ).scalars().all()
    return [SecurityFindingOut.model_validate(f, from_attributes=True) for f in rows]


@router.get(
    "/repositories/{repo_id}/security/overview",
    response_model=SecurityCenterOverviewOut,
)
async def security_center_overview(
    repo_id: int,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> SecurityCenterOverviewOut:
    """Return aggregated security telemetry and KG attack-surface exposure."""
    repo = await get_accessible_repository(db, repo_id, user_id)
    return await get_security_center_overview(db, repo.id)
