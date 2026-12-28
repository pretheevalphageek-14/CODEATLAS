"""Behavioral and Execution Intelligence service backed by the Knowledge Graph."""

from __future__ import annotations

import re
from collections import defaultdict, deque
from typing import Dict, List, Sequence, Set, Tuple

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.intelligence import CodeChunk, RepositoryFile
from app.models.knowledge_graph import KGEdge, KGNode
from app.models.repository import Repository
from app.schemas.behavioral import (
    BehavioralFlowSummary,
    BehavioralHotspot,
    BehavioralOverviewResponse,
    BehavioralTraceHop,
    BehavioralTraceResponse,
)

BRANCH_TOKEN_RE = re.compile(
    r"\b(if|elif|else|for|while|switch|case|try|except|catch|finally|match)\b"
)
ASYNC_TOKEN_RE = re.compile(
    r"\b(async\s+def|async\s+function|await\s+|asyncio\.|Promise\.all|create_task)\b"
)

SIDE_EFFECT_PATTERNS: List[Tuple[str, re.Pattern[str]]] = [
    ("database_write", re.compile(r"\.(commit|add|delete|execute|flush|insert|update)\s*\(")),
    ("network_io", re.compile(r"\b(httpx|fetch|axios|requests\.(get|post|put|delete)|WebSocket)\b")),
    ("filesystem_io", re.compile(r"\b(open|write_text|read_text|unlink|mkdir|os\.remove)\s*\(")),
    ("process_exec", re.compile(r"\b(subprocess|os\.system|spawn|exec)\b")),
]


def _detect_side_effects(content: str) -> List[str]:
    found: List[str] = []
    for label, pattern in SIDE_EFFECT_PATTERNS:
        if pattern.search(content):
            found.append(label)
    return found


def _analyze_chunk_behavior(chunk: CodeChunk) -> Tuple[int, bool, List[str]]:
    branches = len(BRANCH_TOKEN_RE.findall(chunk.content))
    is_async = bool(ASYNC_TOKEN_RE.search(chunk.content))
    side_effects = _detect_side_effects(chunk.content)
    return branches, is_async, side_effects


def _build_behavioral_flows(
    kg_nodes: Sequence[KGNode],
    kg_edges: Sequence[KGEdge],
    file_side_effects: Dict[str, Set[str]],
    async_files: Set[str],
) -> List[BehavioralFlowSummary]:
    adj: Dict[str, List[Tuple[str, str]]] = defaultdict(list)
    in_degree: Dict[str, int] = defaultdict(int)
    node_map = {n.node_key: n for n in kg_nodes}

    for edge in kg_edges:
        if edge.edge_type in {"CALLS", "IMPORTS"}:
            adj[edge.source_key].append((edge.target_key, edge.edge_type))
            in_degree[edge.target_key] += 1

    # Prioritize file/symbol roots with outgoing edges and low in-degree
    roots = [
        n
        for n in kg_nodes
        if n.node_type in {"file", "symbol"} and len(adj.get(n.node_key, [])) > 0
    ]
    roots.sort(key=lambda n: (in_degree.get(n.node_key, 0), -len(adj.get(n.node_key, []))))

    flows: List[BehavioralFlowSummary] = []
    for root in roots[:12]:
        steps: List[str] = [root.node_key]
        visited = {root.node_key}
        queue: deque[Tuple[str, int]] = deque([(root.node_key, 0)])
        effects: Set[str] = set()
        has_async = False

        if root.file_path:
            effects.update(file_side_effects.get(root.file_path, set()))
            if root.file_path in async_files:
                has_async = True

        while queue and len(steps) < 8:
            curr, depth = queue.popleft()
            if depth >= 3:
                continue
            for nxt, _ in sorted(adj.get(curr, [])):
                if nxt not in visited:
                    visited.add(nxt)
                    steps.append(nxt)
                    queue.append((nxt, depth + 1))
                    nxt_node = node_map.get(nxt)
                    if nxt_node and nxt_node.file_path:
                        effects.update(file_side_effects.get(nxt_node.file_path, set()))
                        if nxt_node.file_path in async_files:
                            has_async = True

        flows.append(
            BehavioralFlowSummary(
                root_key=root.node_key,
                root_label=root.file_path or root.name,
                flow_kind="call_chain" if root.node_type == "symbol" else "module_flow",
                hop_count=max(0, len(steps) - 1),
                steps=steps,
                contains_async=has_async,
                side_effects=sorted(effects),
            )
        )
    return flows


async def get_behavioral_overview(
    db: AsyncSession, repo: Repository
) -> BehavioralOverviewResponse:
    """Compute static behavioral, concurrency, and execution-flow intelligence."""
    files = list(
        (
            await db.execute(
                select(RepositoryFile).where(RepositoryFile.repository_id == repo.id)
            )
        )
        .scalars()
        .all()
    )
    if not files:
        return BehavioralOverviewResponse(
            repository_id=repo.id,
            status="needs_indexing",
            summary="Repository has no indexed files yet. Index the repository to unlock Behavioral Intelligence.",
        )

    chunks = list(
        (
            await db.execute(
                select(CodeChunk).where(CodeChunk.repository_id == repo.id)
            )
        )
        .scalars()
        .all()
    )
    kg_nodes = list(
        (
            await db.execute(
                select(KGNode).where(KGNode.repository_id == repo.id)
            )
        )
        .scalars()
        .all()
    )
    kg_edges = list(
        (
            await db.execute(
                select(KGEdge).where(KGEdge.repository_id == repo.id)
            )
        )
        .scalars()
        .all()
    )

    hotspots: List[BehavioralHotspot] = []
    async_count = 0
    side_effect_count = 0
    file_side_effects: Dict[str, Set[str]] = defaultdict(set)
    async_files: Set[str] = set()

    for chunk in chunks:
        branch_score, is_async, side_effects = _analyze_chunk_behavior(chunk)
        if is_async:
            async_count += 1
            async_files.add(chunk.file_path)
        if side_effects:
            side_effect_count += 1
            file_side_effects[chunk.file_path].update(side_effects)

        if branch_score > 0 or is_async or side_effects:
            hotspots.append(
                BehavioralHotspot(
                    file_path=chunk.file_path,
                    symbol_name=chunk.symbol_name,
                    symbol_type=chunk.symbol_type,
                    start_line=chunk.start_line,
                    end_line=chunk.end_line,
                    branch_score=branch_score,
                    is_async=is_async,
                    side_effects=side_effects,
                )
            )

    hotspots.sort(key=lambda h: (-h.branch_score, -len(h.side_effects), h.file_path))
    flows = _build_behavioral_flows(kg_nodes, kg_edges, file_side_effects, async_files)
    traceable_targets = sorted(
        {n.node_key for n in kg_nodes if n.node_type in {"file", "symbol"}}
    )[:150]

    return BehavioralOverviewResponse(
        repository_id=repo.id,
        status="completed",
        summary=(
            f"Analyzed {len(chunks)} symbol(s) across {len(files)} file(s): "
            f"{async_count} async symbol(s), {side_effect_count} side-effect boundary symbol(s), "
            f"and {len(flows)} reconstructed execution flow(s)."
        ),
        total_symbols_analyzed=len(chunks),
        async_symbol_count=async_count,
        side_effect_symbol_count=side_effect_count,
        entry_flows=flows,
        complexity_hotspots=hotspots[:25],
        traceable_targets=traceable_targets,
    )


async def trace_behavioral_path(
    db: AsyncSession,
    repo: Repository,
    target_key: str,
    direction: str = "downstream",
    max_depth: int = 4,
) -> BehavioralTraceResponse:
    """Trace upstream callers or downstream execution paths in the Knowledge Graph."""
    kg_nodes = list(
        (
            await db.execute(
                select(KGNode).where(KGNode.repository_id == repo.id)
            )
        )
        .scalars()
        .all()
    )
    kg_edges = list(
        (
            await db.execute(
                select(KGEdge).where(KGEdge.repository_id == repo.id)
            )
        )
        .scalars()
        .all()
    )
    chunks = list(
        (
            await db.execute(
                select(CodeChunk).where(CodeChunk.repository_id == repo.id)
            )
        )
        .scalars()
        .all()
    )

    file_effects: Dict[str, Set[str]] = defaultdict(set)
    for c in chunks:
        effects = _detect_side_effects(c.content)
        if effects:
            file_effects[c.file_path].update(effects)

    node_map = {n.node_key: n for n in kg_nodes}
    adj: Dict[str, List[Tuple[str, str]]] = defaultdict(list)
    for e in kg_edges:
        if direction == "downstream":
            adj[e.source_key].append((e.target_key, e.edge_type))
        else:
            adj[e.target_key].append((e.source_key, e.edge_type))

    visited: List[str] = [target_key]
    seen: Set[str] = {target_key}
    hops: List[BehavioralTraceHop] = []
    reached_effects: Set[str] = set()
    queue: deque[Tuple[str, int]] = deque([(target_key, 0)])

    while queue:
        curr, depth = queue.popleft()
        curr_node = node_map.get(curr)
        if curr_node and curr_node.file_path:
            reached_effects.update(file_effects.get(curr_node.file_path, set()))

        if depth >= max_depth:
            continue

        for nxt, edge_type in sorted(adj.get(curr, [])):
            hops.append(
                BehavioralTraceHop(
                    depth=depth + 1,
                    source_key=curr if direction == "downstream" else nxt,
                    target_key=nxt if direction == "downstream" else curr,
                    edge_type=edge_type,
                )
            )
            if nxt not in seen:
                seen.add(nxt)
                visited.append(nxt)
                queue.append((nxt, depth + 1))

    return BehavioralTraceResponse(
        repository_id=repo.id,
        target_key=target_key,
        direction=direction,
        visited_nodes=visited,
        hops=hops[:100],
        reached_side_effects=sorted(reached_effects),
    )
