"""Reverse Engineering Studio API endpoints."""

from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_optional_user_id
from app.database.session import get_db
from app.schemas.reverse_engineering import (
    ReverseEngineeringReportResponse,
    ReverseEngineeringScanRequest,
)
from app.services.repository_service import get_accessible_repository
from app.services.reverse_engineering_service import (
    get_reverse_engineering_report,
    list_reverse_engineering_reports,
    run_reverse_engineering_scan,
)

router = APIRouter(tags=["Reverse Engineering"])


@router.post(
    "/repositories/{repo_id}/reverse-engineering/scan",
    response_model=ReverseEngineeringReportResponse,
)
async def trigger_reverse_engineering_scan(
    repo_id: int,
    payload: ReverseEngineeringScanRequest,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> ReverseEngineeringReportResponse:
    """Run Quick Scan, Deep Analysis, or Forensic Analysis on a repository."""
    repo = await get_accessible_repository(db, repo_id, user_id)
    return await run_reverse_engineering_scan(
        db=db,
        repo=repo,
        scan_mode=payload.scan_mode,
        focus_path=payload.focus_path,
    )


@router.get(
    "/repositories/{repo_id}/reverse-engineering/reports",
    response_model=List[ReverseEngineeringReportResponse],
)
async def get_reverse_engineering_reports(
    repo_id: int,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> List[ReverseEngineeringReportResponse]:
    """List persisted Reverse Engineering reports for a repository."""
    repo = await get_accessible_repository(db, repo_id, user_id)
    return await list_reverse_engineering_reports(db, repo.id)


@router.get(
    "/repositories/{repo_id}/reverse-engineering/reports/{report_id}",
    response_model=ReverseEngineeringReportResponse,
)
async def get_reverse_engineering_report_detail(
    repo_id: int,
    report_id: int,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> ReverseEngineeringReportResponse:
    """Fetch a specific Reverse Engineering report."""
    repo = await get_accessible_repository(db, repo_id, user_id)
    report = await get_reverse_engineering_report(db, repo.id, report_id)
    if not report:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Reverse engineering report not found.",
        )
    return report
