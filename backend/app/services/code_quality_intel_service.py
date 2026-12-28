"""Stage 2 Code Intelligence: duplicate detection, dead symbol candidates, and index versioning."""

from __future__ import annotations

import hashlib
import re
from collections import defaultdict
from typing import Dict, List, Set

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.intelligence import CodeChunk, IndexingJob
from app.models.knowledge_graph import KGEdge, KGNode

WS_RE = re.compile(r"\s+")
ENTRY_SYMBOL_NAMES = {"main", "app", "router", "health_check", "__init__"}


async def detect_duplicate_chunks(db: AsyncSession, repository_id: int) -> Dict[str, object]:
    """Hash normalized AST chunk bodies to detect exact/near-duplicate implementations."""
    chunks = (
        await db.execute(
            select(CodeChunk).where(CodeChunk.repository_id == repository_id)
        )
    ).scalars().all()

    buckets: Dict[str, List[CodeChunk]] = defaultdict(list)
    for c in chunks:
        normalized = WS_RE.sub(" ", c.content.strip())
        if len(normalized) < 80:
            continue
        digest = hashlib.sha256(normalized.encode("utf-8")).hexdigest()[:16]
        buckets[digest].append(c)

    groups = []
    for digest, items in buckets.items():
        if len(items) >= 2:
            groups.append(
                {
                    "fingerprint": digest,
                    "occurrences": len(items),
                    "locations": [
                        {
                            "file_path": i.file_path,
                            "symbol_name": i.symbol_name,
                            "start_line": i.start_line,
                            "end_line": i.end_line,
                        }
                        for i in items[:10]
                    ],
                }
            )
    groups.sort(key=lambda g: -int(g["occurrences"]))
    return {"repository_id": repository_id, "duplicate_groups": groups[:20]}


async def detect_dead_symbols(db: AsyncSession, repository_id: int) -> Dict[str, object]:
    """Identify symbol KGNodes with zero incoming CALLS edges."""
    nodes = (
        await db.execute(
            select(KGNode).where(
                KGNode.repository_id == repository_id,
                KGNode.node_type == "symbol",
            )
        )
    ).scalars().all()
    edges = (
        await db.execute(
            select(KGEdge).where(
                KGEdge.repository_id == repository_id,
                KGEdge.edge_type == "CALLS",
            )
        )
    ).scalars().all()

    called_keys: Set[str] = {e.target_key for e in edges}
    candidates = []
    for n in nodes:
        if n.node_key in called_keys:
            continue
        if n.name in ENTRY_SYMBOL_NAMES or n.name.startswith("test_"):
            continue
        if n.file_path and ("tests/" in n.file_path or "__tests__" in n.file_path):
            continue
        candidates.append(
            {
                "node_key": n.node_key,
                "symbol_name": n.name,
                "file_path": n.file_path,
                "start_line": n.start_line,
                "reason": "No incoming CALLS edges detected in Knowledge Graph (candidate only).",
            }
        )
    return {"repository_id": repository_id, "dead_symbol_candidates": candidates[:40]}


async def get_index_versions(db: AsyncSession, repository_id: int) -> Dict[str, object]:
    """Return chronological indexing job versions for a repository."""
    jobs = (
        await db.execute(
            select(IndexingJob)
            .where(IndexingJob.repository_id == repository_id)
            .order_by(IndexingJob.id.desc())
            .limit(20)
        )
    ).scalars().all()
    return {
        "repository_id": repository_id,
        "versions": [
            {
                "version_id": j.id,
                "branch": j.branch,
                "status": j.status,
                "incremental": j.incremental,
                "processed_files": j.processed_files,
                "chunks_created": j.chunks_created,
                "created_at": j.created_at.isoformat() if j.created_at else None,
            }
            for j in jobs
        ],
    }
