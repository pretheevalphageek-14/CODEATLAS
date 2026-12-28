"""Multi-workspace management and backup/restore service."""

from __future__ import annotations

import json
from datetime import datetime, timezone
from typing import List, Optional

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.workspace import Workspace
from app.schemas.workspace import (
    WorkspaceBackupOut,
    WorkspaceCreateRequest,
    WorkspaceOut,
    WorkspaceRestoreRequest,
    WorkspaceUpdateRequest,
)


def _to_out(row: Workspace) -> WorkspaceOut:
    return WorkspaceOut(
        id=row.id,
        name=row.name,
        description=row.description,
        repository_ids=[int(x) for x in json.loads(row.repository_ids_json or "[]")],
        active_repository_id=row.active_repository_id,
        layout_mode=row.layout_mode,
        settings=json.loads(row.settings_json or "{}"),
        created_at=row.created_at,
        updated_at=row.updated_at,
    )


async def list_workspaces(db: AsyncSession) -> List[WorkspaceOut]:
    rows = (
        await db.execute(
            select(Workspace).order_by(Workspace.updated_at.desc(), Workspace.id.desc())
        )
    ).scalars().all()
    return [_to_out(r) for r in rows]


async def get_workspace_or_404(db: AsyncSession, workspace_id: int) -> Workspace:
    row = (
        await db.execute(select(Workspace).where(Workspace.id == workspace_id))
    ).scalar_one_or_none()
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found."
        )
    return row


async def create_workspace(
    db: AsyncSession, payload: WorkspaceCreateRequest
) -> WorkspaceOut:
    unique_ids = list(dict.fromkeys(payload.repository_ids))
    active_id = payload.active_repository_id
    if active_id is None and unique_ids:
        active_id = unique_ids[0]
    row = Workspace(
        name=payload.name.strip(),
        description=payload.description.strip(),
        repository_ids_json=json.dumps(unique_ids),
        active_repository_id=active_id,
        layout_mode=payload.layout_mode,
        settings_json=json.dumps(payload.settings),
    )
    db.add(row)
    await db.commit()
    await db.refresh(row)
    return _to_out(row)


async def update_workspace(
    db: AsyncSession, workspace_id: int, payload: WorkspaceUpdateRequest
) -> WorkspaceOut:
    row = await get_workspace_or_404(db, workspace_id)
    if payload.name is not None:
        row.name = payload.name.strip()
    if payload.description is not None:
        row.description = payload.description.strip()
    if payload.repository_ids is not None:
        row.repository_ids_json = json.dumps(list(dict.fromkeys(payload.repository_ids)))
    if payload.active_repository_id is not None:
        row.active_repository_id = payload.active_repository_id
    if payload.layout_mode is not None:
        row.layout_mode = payload.layout_mode
    if payload.settings is not None:
        row.settings_json = json.dumps(payload.settings)
    await db.commit()
    await db.refresh(row)
    return _to_out(row)


async def delete_workspace(db: AsyncSession, workspace_id: int) -> None:
    row = await get_workspace_or_404(db, workspace_id)
    await db.delete(row)
    await db.commit()


async def export_workspace_backup(
    db: AsyncSession, workspace_id: int
) -> WorkspaceBackupOut:
    row = await get_workspace_or_404(db, workspace_id)
    return WorkspaceBackupOut(
        exported_at=datetime.now(timezone.utc),
        workspace=_to_out(row),
    )


async def restore_workspace_backup(
    db: AsyncSession, payload: WorkspaceRestoreRequest
) -> WorkspaceOut:
    req = WorkspaceCreateRequest(
        name=payload.name,
        description=payload.description,
        repository_ids=payload.repository_ids,
        active_repository_id=payload.active_repository_id,
        layout_mode=payload.layout_mode,
        settings=payload.settings,
    )
    return await create_workspace(db, req)
