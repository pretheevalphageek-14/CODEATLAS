"""Stage 3 & 9: Performance analysis, N+1 query detection, and stack-trace explanation."""

from __future__ import annotations

import re
from typing import Dict, List

from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.intelligence import CodeChunk
from app.models.knowledge_graph import KGEdge

LOOP_RE = re.compile(r"\b(for|while)\b")
DB_CALL_RE = re.compile(r"\.(execute|query|commit|flush|findOne|findMany)\s*\(")
BLOCKING_IN_ASYNC_RE = re.compile(r"\b(time\.sleep|requests\.(get|post)|subprocess\.run)\b")
UNBOUNDED_QUERY_RE = re.compile(r"\.all\(\)|SELECT\s+\*\s+FROM", re.IGNORECASE)
TRACE_FRAME_RE = re.compile(r'([a-zA-Z0-9_./\\-]+\.(?:py|ts|tsx|js|jsx))(?::|", line )(\d+)')


async def analyze_performance_and_queries(
    db: AsyncSession, repository_id: int
) -> Dict[str, object]:
    """Scan indexed AST chunks for N+1 query risks, blocking async I/O, and unbounded queries."""
    chunks = (
        await db.execute(
            select(CodeChunk).where(CodeChunk.repository_id == repository_id)
        )
    ).scalars().all()

    findings: List[Dict[str, object]] = []
    for c in chunks:
        text = c.content
        if LOOP_RE.search(text) and DB_CALL_RE.search(text):
            findings.append(
                {
                    "category": "n_plus_one_query",
                    "severity": "high",
                    "file_path": c.file_path,
                    "symbol_name": c.symbol_name,
                    "line_number": c.start_line,
                    "description": "Database query or commit inside a loop may cause N+1 query latency.",
                }
            )
        if ("async def " in text or "async function" in text) and BLOCKING_IN_ASYNC_RE.search(text):
            findings.append(
                {
                    "category": "blocking_async_io",
                    "severity": "medium",
                    "file_path": c.file_path,
                    "symbol_name": c.symbol_name,
                    "line_number": c.start_line,
                    "description": "Synchronous blocking call detected inside an async function.",
                }
            )
        if UNBOUNDED_QUERY_RE.search(text) and "limit(" not in text.lower():
            findings.append(
                {
                    "category": "unbounded_query",
                    "severity": "low",
                    "file_path": c.file_path,
                    "symbol_name": c.symbol_name,
                    "line_number": c.start_line,
                    "description": "Query fetches all rows without an explicit `.limit()`.",
                }
            )

    return {
        "repository_id": repository_id,
        "total_findings": len(findings),
        "findings": findings[:40],
    }


async def explain_stack_trace(
    db: AsyncSession, repository_id: int, stack_trace: str
) -> Dict[str, object]:
    """Parse stack-trace file:line frames and correlate them with indexed symbols & KG edges."""
    matches = TRACE_FRAME_RE.findall(stack_trace)
    frames: List[Dict[str, object]] = []

    for raw_path, line_str in matches[:12]:
        norm = raw_path.replace("\\", "/")
        line_no = int(line_str)
        chunks = (
            await db.execute(
                select(CodeChunk).where(
                    CodeChunk.repository_id == repository_id,
                    CodeChunk.file_path.contains(norm.split("/")[-1]),
                )
            )
        ).scalars().all()

        matched_chunk = next(
            (c for c in chunks if c.start_line <= line_no <= c.end_line),
            chunks[0] if chunks else None,
        )
        file_path = matched_chunk.file_path if matched_chunk else norm
        edges = (
            await db.execute(
                select(KGEdge)
                .where(
                    KGEdge.repository_id == repository_id,
                    or_(
                        KGEdge.source_key == f"file:{file_path}",
                        KGEdge.target_key == f"file:{file_path}",
                    ),
                )
                .limit(8)
            )
        ).scalars().all()

        frames.append(
            {
                "file_path": file_path,
                "line_number": line_no,
                "symbol_name": matched_chunk.symbol_name if matched_chunk else None,
                "related_edges": [
                    f"{e.source_key} --[{e.edge_type}]--> {e.target_key}" for e in edges
                ],
            }
        )

    return {
        "repository_id": repository_id,
        "parsed_frame_count": len(frames),
        "frames": frames,
        "summary": (
            f"Mapped {len(frames)} stack-trace frame(s) against indexed repository symbols."
            if frames
            else "No recognizable file:line frames found in the stack trace."
        ),
    }
