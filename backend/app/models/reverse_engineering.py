"""ORM model for Phase 04 Reverse Engineering Studio reports."""

from datetime import datetime, timezone
from sqlalchemy import DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column
from app.database.session import Base


class ReverseEngineeringReport(Base):
    """Persisted reverse engineering analysis report grounded in the Knowledge Graph."""

    __tablename__ = "reverse_engineering_reports"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    repository_id: Mapped[int] = mapped_column(
        ForeignKey("repositories.id", ondelete="CASCADE"), index=True
    )
    scan_mode: Mapped[str] = mapped_column(String(32), index=True)
    status: Mapped[str] = mapped_column(String(32), default="completed")
    summary: Mapped[str] = mapped_column(Text, default="")
    tech_stack_json: Mapped[str] = mapped_column(Text, default="[]")
    architecture_json: Mapped[str] = mapped_column(Text, default="{}")
    api_endpoints_json: Mapped[str] = mapped_column(Text, default="[]")
    database_models_json: Mapped[str] = mapped_column(Text, default="[]")
    execution_flows_json: Mapped[str] = mapped_column(Text, default="[]")
    forensic_findings_json: Mapped[str] = mapped_column(Text, default="[]")
    markdown_report: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )
