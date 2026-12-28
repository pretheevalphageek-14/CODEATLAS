"""Pydantic schemas for Stage 1 Multi-Workspace Management & Backup/Restore."""

from datetime import datetime
from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field

LayoutMode = Literal["standard", "split"]


class WorkspaceCreateRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    description: str = Field(default="", max_length=1000)
    repository_ids: List[int] = []
    active_repository_id: Optional[int] = None
    layout_mode: LayoutMode = "standard"
    settings: Dict[str, Any] = {}


class WorkspaceUpdateRequest(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    description: Optional[str] = Field(default=None, max_length=1000)
    repository_ids: Optional[List[int]] = None
    active_repository_id: Optional[int] = None
    layout_mode: Optional[LayoutMode] = None
    settings: Optional[Dict[str, Any]] = None


class WorkspaceOut(BaseModel):
    id: int
    name: str
    description: str
    repository_ids: List[int] = []
    active_repository_id: Optional[int] = None
    layout_mode: str
    settings: Dict[str, Any] = {}
    created_at: datetime
    updated_at: datetime


class WorkspaceBackupOut(BaseModel):
    schema_version: str = "1.0"
    exported_at: datetime
    workspace: WorkspaceOut


class WorkspaceRestoreRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    description: str = ""
    repository_ids: List[int] = []
    active_repository_id: Optional[int] = None
    layout_mode: LayoutMode = "standard"
    settings: Dict[str, Any] = {}
