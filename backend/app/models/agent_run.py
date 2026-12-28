"""ORM model for Phase 07 Autonomous AI Agent System runs."""

from datetime import datetime, timezone
from sqlalchemy import DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column
from app.database.session import Base


class AgentRun(Base):
    """Persisted autonomous agent execution trace with sandboxed patch proposals."""

    __tablename__ = "agent_runs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    repository_id: Mapped[int] = mapped_column(
        ForeignKey("repositories.id", ondelete="CASCADE"), index=True
    )
    agent_role: Mapped[str] = mapped_column(String(64), index=True)
    goal: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(32), default="completed")
    steps_json: Mapped[str] = mapped_column(Text, default="[]")
    proposed_patches_json: Mapped[str] = mapped_column(Text, default="[]")
    final_summary: Mapped[str] = mapped_column(Text, default="")
    permission_tier: Mapped[str] = mapped_column(String(32), default="proposed_modifications")
    approval_status: Mapped[str] = mapped_column(String(32), default="pending_approval")
    estimated_tokens: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )
