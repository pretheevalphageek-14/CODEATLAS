"""Bug detection endpoints."""

from typing import List, Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_optional_user_id
from app.database.session import get_db
from app.models.analysis import AnalysisFinding
from app.models.knowledge_graph import KGEdge
from app.schemas.analysis import BugDebugContextOut, BugFindingOut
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


@router.get("/repositories/{repo_id}/bugs/debug-context", response_model=BugDebugContextOut)
async def get_bug_debug_context(
    repo_id: int,
    file_path: str = Query(..., min_length=1),
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> BugDebugContextOut:
    """Return Knowledge Graph callers, callees, and debug steps for a file."""
    repo = await get_accessible_repository(db, repo_id, user_id)
    findings = (
        await db.execute(
            select(AnalysisFinding).where(
                AnalysisFinding.repository_id == repo.id,
                AnalysisFinding.file_path == file_path,
            )
        )
    ).scalars().all()
    edges = (
        await db.execute(select(KGEdge).where(KGEdge.repository_id == repo.id))
    ).scalars().all()

    file_key = f"file:{file_path}"
    imported_by = sorted(
        {
            e.source_key.removeprefix("file:")
            for e in edges
            if e.target_key == file_key and e.source_key != file_key
        }
    )
    imports_or_calls = sorted(
        {
            e.target_key.removeprefix("file:").removeprefix("symbol:")
            for e in edges
            if e.source_key == file_key and e.target_key != file_key
        }
    )

    debug_steps = [
        f"Inspect {len(findings)} static finding(s) in `{file_path}`.",
        f"Verify {len(imported_by)} upstream dependent(s) before applying a fix."
        if imported_by
        else f"No upstream Knowledge Graph dependents detected for `{file_path}`.",
        f"Trace {len(imports_or_calls)} downstream target(s) during regression testing."
        if imports_or_calls
        else "Check unit tests covering this module directly.",
    ]

    return BugDebugContextOut(
        repository_id=repo.id,
        file_path=file_path,
        findings=[BugFindingOut.model_validate(f, from_attributes=True) for f in findings],
        imported_by=imported_by[:15],
        imports_or_calls=imports_or_calls[:15],
        debug_steps=debug_steps,
    )
