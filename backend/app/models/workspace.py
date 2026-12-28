"""ORM model for Stage 1 Multi-Workspace Management."""

from datetime import datetime, timezone
from typing import Optional
from sqlalchemy import DateTime, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column
from app.database.session import Base


class Workspace(Base):
    """Named engineering workspace holding multiple open repositories and layout settings."""

    __tablename__ = "workspaces"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(120), index=True)
    description: Mapped[str] = mapped_column(Text, default="")
    repository_ids_json: Mapped[str] = mapped_column(Text, default="[]")
    active_repository_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    layout_mode: Mapped[str] = mapped_column(String(32), default="standard")
    settings_json: Mapped[str] = mapped_column(Text, default="{}")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )
