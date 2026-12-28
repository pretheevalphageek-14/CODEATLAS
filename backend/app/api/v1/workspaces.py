"""Multi-Workspace Management and Backup/Restore API endpoints."""

from typing import List

from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.database.session import get_db
from app.schemas.workspace import (
    WorkspaceBackupOut,
    WorkspaceCreateRequest,
    WorkspaceOut,
    WorkspaceRestoreRequest,
    WorkspaceUpdateRequest,
)
from app.services.workspace_service import (
    create_workspace,
    delete_workspace,
    export_workspace_backup,
    list_workspaces,
    restore_workspace_backup,
    update_workspace,
)

router = APIRouter(prefix="/workspaces", tags=["Workspaces"])


@router.get("", response_model=List[WorkspaceOut])
async def get_workspaces(db: AsyncSession = Depends(get_db)) -> List[WorkspaceOut]:
    """List saved engineering workspaces."""
    return await list_workspaces(db)


@router.post("", response_model=WorkspaceOut, status_code=status.HTTP_201_CREATED)
async def create_new_workspace(
    payload: WorkspaceCreateRequest,
    db: AsyncSession = Depends(get_db),
) -> WorkspaceOut:
    """Create a new workspace."""
    return await create_workspace(db, payload)


@router.patch("/{workspace_id}", response_model=WorkspaceOut)
async def patch_workspace(
    workspace_id: int,
    payload: WorkspaceUpdateRequest,
    db: AsyncSession = Depends(get_db),
) -> WorkspaceOut:
    """Update workspace repositories, active repository, or layout."""
    return await update_workspace(db, workspace_id, payload)


@router.delete("/{workspace_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_workspace(
    workspace_id: int,
    db: AsyncSession = Depends(get_db),
) -> None:
    """Delete a workspace."""
    await delete_workspace(db, workspace_id)


@router.get("/{workspace_id}/backup", response_model=WorkspaceBackupOut)
async def backup_workspace(
    workspace_id: int,
    db: AsyncSession = Depends(get_db),
) -> WorkspaceBackupOut:
    """Export a workspace configuration backup."""
    return await export_workspace_backup(db, workspace_id)


@router.post("/restore", response_model=WorkspaceOut, status_code=status.HTTP_201_CREATED)
async def restore_workspace(
    payload: WorkspaceRestoreRequest,
    db: AsyncSession = Depends(get_db),
) -> WorkspaceOut:
    """Restore a workspace from a backup payload."""
    return await restore_workspace_backup(db, payload)
