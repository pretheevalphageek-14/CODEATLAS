"""Repository Knowledge Graph ORM models shared across all CODEATLAS 2.0 pillars."""

from typing import Optional
from sqlalchemy import ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column
from app.database.session import Base


class KGNode(Base):
    """Normalized node in the shared Repository Knowledge Graph."""

    __tablename__ = "kg_nodes"
    __table_args__ = (
        UniqueConstraint("repository_id", "node_key", name="uq_kg_repo_node_key"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    repository_id: Mapped[int] = mapped_column(
        ForeignKey("repositories.id", ondelete="CASCADE"), index=True
    )
    node_key: Mapped[str] = mapped_column(String(1000), index=True)
    node_type: Mapped[str] = mapped_column(String(32), index=True)
    name: Mapped[str] = mapped_column(String(255), index=True)
    file_path: Mapped[Optional[str]] = mapped_column(String(1000), nullable=True, index=True)
    language: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    start_line: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    end_line: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    metadata_json: Mapped[str] = mapped_column(Text, default="{}")


class KGEdge(Base):
    """Directed relationship edge in the shared Repository Knowledge Graph."""

    __tablename__ = "kg_edges"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    repository_id: Mapped[int] = mapped_column(
        ForeignKey("repositories.id", ondelete="CASCADE"), index=True
    )
    source_key: Mapped[str] = mapped_column(String(1000), index=True)
    target_key: Mapped[str] = mapped_column(String(1000), index=True)
    edge_type: Mapped[str] = mapped_column(String(32), index=True)
    confidence: Mapped[str] = mapped_column(String(32), default="direct")
    line_number: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
