"""Knowledge Graph and Reverse Engineering context enrichment for the AI Assistant."""

from __future__ import annotations

import json
from typing import List, Optional, Set, Tuple

from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.knowledge_graph import KGEdge
from app.models.reverse_engineering import ReverseEngineeringReport
from app.schemas.retrieval import RetrievedChunk


async def build_kg_and_studio_context(
    db: AsyncSession,
    repository_id: int,
    retrieved_chunks: List[RetrievedChunk],
    focus_file: Optional[str] = None,
) -> Tuple[str, int]:
    """Expand retrieved chunks with 1-hop Knowledge Graph edges and Reverse Engineering context."""
    target_keys: Set[str] = set()
    if focus_file:
        target_keys.add(f"file:{focus_file}")
    for chunk in retrieved_chunks[:8]:
        target_keys.add(f"file:{chunk.file_path}")
        if chunk.symbol_name:
            target_keys.add(f"symbol:{chunk.file_path}::{chunk.symbol_name}")

    kg_lines: List[str] = []
    if target_keys:
        edges = (
            await db.execute(
                select(KGEdge)
                .where(
                    KGEdge.repository_id == repository_id,
                    or_(
                        KGEdge.source_key.in_(target_keys),
                        KGEdge.target_key.in_(target_keys),
                    ),
                )
                .limit(30)
            )
        ).scalars().all()
        for edge in edges:
            kg_lines.append(
                f"- {edge.source_key} --[{edge.edge_type}]--> {edge.target_key}"
            )

    studio_lines: List[str] = []
    latest_report = (
        await db.execute(
            select(ReverseEngineeringReport)
            .where(
                ReverseEngineeringReport.repository_id == repository_id,
                ReverseEngineeringReport.status == "completed",
            )
            .order_by(ReverseEngineeringReport.id.desc())
            .limit(1)
        )
    ).scalar_one_or_none()

    if latest_report:
        studio_lines.append(f"Latest Reverse Engineering Summary: {latest_report.summary}")
        endpoints = json.loads(latest_report.api_endpoints_json or "[]")[:8]
        if endpoints:
            ep_str = ", ".join(f"{e.get('method')} {e.get('path')}" for e in endpoints)
            studio_lines.append(f"Discovered API Endpoints: {ep_str}")
        models = json.loads(latest_report.database_models_json or "[]")[:8]
        if models:
            m_str = ", ".join(str(m.get("model_name")) for m in models)
            studio_lines.append(f"Database Models: {m_str}")

    sections: List[str] = []
    if kg_lines:
        sections.append("Knowledge Graph Relationships:\n" + "\n".join(kg_lines))
    if studio_lines:
        sections.append("Reverse Engineering Context:\n" + "\n".join(studio_lines))

    return "\n\n".join(sections), len(kg_lines)
