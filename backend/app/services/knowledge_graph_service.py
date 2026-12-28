"""Central Repository Knowledge Graph builder and query service."""

from collections import Counter, defaultdict
from pathlib import PurePosixPath
from typing import Dict, List, Optional, Set, Tuple

from fastapi import HTTPException, status
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.intelligence import CodeChunk, FileDependency, RepositoryFile
from app.models.knowledge_graph import KGEdge, KGNode
from app.schemas.knowledge_graph import (
    KGEdgeOut,
    KGNeighborsResponse,
    KGNodeOut,
    KnowledgeGraphResponse,
)
from app.services.architecture_service import _resolve_internal_target
from app.services.code_intelligence.ast_parser import parse_source_code


async def rebuild_repository_knowledge_graph(
    db: AsyncSession, repository_id: int
) -> KnowledgeGraphResponse:
    """Rebuild the unified Knowledge Graph from indexed files, chunks, and dependencies."""
    files = (
        await db.execute(
            select(RepositoryFile).where(RepositoryFile.repository_id == repository_id)
        )
    ).scalars().all()
    chunks = (
        await db.execute(
            select(CodeChunk).where(CodeChunk.repository_id == repository_id)
        )
    ).scalars().all()
    deps = (
        await db.execute(
            select(FileDependency).where(FileDependency.repository_id == repository_id)
        )
    ).scalars().all()

    await db.execute(delete(KGEdge).where(KGEdge.repository_id == repository_id))
    await db.execute(delete(KGNode).where(KGNode.repository_id == repository_id))
    await db.flush()

    nodes_by_key: Dict[str, KGNode] = {}
    edges: List[KGEdge] = []
    seen_edges: Set[Tuple[str, str, str]] = set()

    def add_node(node: KGNode) -> None:
        if node.node_key not in nodes_by_key:
            nodes_by_key[node.node_key] = node

    def add_edge(
        source_key: str,
        target_key: str,
        edge_type: str,
        confidence: str = "direct",
        line_number: Optional[int] = None,
    ) -> None:
        sig = (source_key, target_key, edge_type)
        if sig not in seen_edges and source_key != target_key:
            seen_edges.add(sig)
            edges.append(
                KGEdge(
                    repository_id=repository_id,
                    source_key=source_key,
                    target_key=target_key,
                    edge_type=edge_type,
                    confidence=confidence,
                    line_number=line_number,
                )
            )

    known_paths = {f.file_path for f in files}

    # 1. Module & File nodes + CONTAINS edges
    for f in files:
        parts = PurePosixPath(f.file_path).parts
        module = parts[0] if len(parts) > 1 else "root"
        mod_key = f"module:{module}"
        file_key = f"file:{f.file_path}"

        add_node(
            KGNode(
                repository_id=repository_id,
                node_key=mod_key,
                node_type="module",
                name=module,
            )
        )
        add_node(
            KGNode(
                repository_id=repository_id,
                node_key=file_key,
                node_type="file",
                name=PurePosixPath(f.file_path).name,
                file_path=f.file_path,
                language=f.language,
                start_line=1,
                end_line=max(1, f.line_count),
            )
        )
        add_edge(mod_key, file_key, "CONTAINS", confidence="direct")

    # 2. Symbol nodes (class, function, method, type) + CONTAINS edges
    symbol_key_by_short_name: Dict[str, List[str]] = defaultdict(list)
    for c in chunks:
        if c.symbol_type == "module":
            continue
        sym_key = f"symbol:{c.file_path}::{c.symbol_name}"
        file_key = f"file:{c.file_path}"
        add_node(
            KGNode(
                repository_id=repository_id,
                node_key=sym_key,
                node_type=c.symbol_type,
                name=c.symbol_name,
                file_path=c.file_path,
                language=c.language,
                start_line=c.start_line,
                end_line=c.end_line,
            )
        )
        add_edge(file_key, sym_key, "CONTAINS", confidence="direct", line_number=c.start_line)
        short = c.symbol_name.split(".")[-1]
        symbol_key_by_short_name[short].append(sym_key)
        symbol_key_by_short_name[c.symbol_name].append(sym_key)

    # 3. IMPORTS edges (reusing _resolve_internal_target)
    for d in deps:
        src_key = f"file:{d.source_path}"
        if src_key not in nodes_by_key:
            continue
        resolved = d.resolved_path or _resolve_internal_target(
            d.target_module, d.source_path, known_paths
        )
        if resolved and f"file:{resolved}" in nodes_by_key:
            add_edge(
                src_key,
                f"file:{resolved}",
                "IMPORTS",
                confidence="direct" if d.resolved_path else "inferred",
            )
        elif not d.is_internal and d.target_module:
            ext_key = f"external:{d.target_module}"
            add_node(
                KGNode(
                    repository_id=repository_id,
                    node_key=ext_key,
                    node_type="external",
                    name=d.target_module,
                )
            )
            add_edge(src_key, ext_key, "IMPORTS", confidence="direct")

    # 4. CALLS & INHERITS edges from AST chunks
    for c in chunks:
        if c.symbol_type not in {"function", "method", "class"}:
            continue
        parsed = parse_source_code(c.file_path, c.language, c.content)
        for call in parsed.calls:
            caller_key = f"symbol:{c.file_path}::{c.symbol_name}"
            for target_sym_key in symbol_key_by_short_name.get(call.callee_name, [])[:3]:
                add_edge(
                    caller_key,
                    target_sym_key,
                    "CALLS",
                    confidence="inferred",
                    line_number=c.start_line + call.line_number - 1,
                )
        for inh in parsed.inheritances:
            cls_key = f"symbol:{c.file_path}::{inh.class_name}"
            for base_sym_key in symbol_key_by_short_name.get(inh.base_name, [])[:2]:
                add_edge(
                    cls_key,
                    base_sym_key,
                    "INHERITS",
                    confidence="direct",
                    line_number=c.start_line + inh.line_number - 1,
                )

    for node in nodes_by_key.values():
        db.add(node)
    for edge in edges:
        db.add(edge)
    await db.commit()

    return await query_knowledge_graph(db, repository_id)


async def query_knowledge_graph(
    db: AsyncSession,
    repository_id: int,
    node_type: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = 250,
) -> KnowledgeGraphResponse:
    """Query nodes and edges from the Repository Knowledge Graph."""
    all_nodes = (
        await db.execute(select(KGNode).where(KGNode.repository_id == repository_id))
    ).scalars().all()
    all_edges = (
        await db.execute(select(KGEdge).where(KGEdge.repository_id == repository_id))
    ).scalars().all()

    node_counts = dict(Counter(n.node_type for n in all_nodes))
    edge_counts = dict(Counter(e.edge_type for e in all_edges))

    filtered_nodes = all_nodes
    if node_type:
        filtered_nodes = [n for n in filtered_nodes if n.node_type == node_type]
    if search and search.strip():
        q = search.strip().lower()
        filtered_nodes = [
            n
            for n in filtered_nodes
            if q in n.name.lower() or (n.file_path and q in n.file_path.lower())
        ]

    capped_nodes = filtered_nodes[:limit]
    visible_keys = {n.node_key for n in capped_nodes}
    visible_edges = [
        e
        for e in all_edges
        if e.source_key in visible_keys and e.target_key in visible_keys
    ]

    return KnowledgeGraphResponse(
        repository_id=repository_id,
        node_counts=node_counts,
        edge_counts=edge_counts,
        nodes=[KGNodeOut.model_validate(n, from_attributes=True) for n in capped_nodes],
        edges=[KGEdgeOut.model_validate(e, from_attributes=True) for e in visible_edges],
    )


async def get_node_neighbors(
    db: AsyncSession, repository_id: int, node_key: str
) -> KGNeighborsResponse:
    """Return incoming and outgoing Knowledge Graph edges for a specific node."""
    node = (
        await db.execute(
            select(KGNode).where(
                KGNode.repository_id == repository_id, KGNode.node_key == node_key
            )
        )
    ).scalar_one_or_none()
    if node is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Knowledge graph node not found.",
        )

    incoming = (
        await db.execute(
            select(KGEdge).where(
                KGEdge.repository_id == repository_id, KGEdge.target_key == node_key
            )
        )
    ).scalars().all()
    outgoing = (
        await db.execute(
            select(KGEdge).where(
                KGEdge.repository_id == repository_id, KGEdge.source_key == node_key
            )
        )
    ).scalars().all()

    return KGNeighborsResponse(
        repository_id=repository_id,
        node=KGNodeOut.model_validate(node, from_attributes=True),
        incoming=[KGEdgeOut.model_validate(e, from_attributes=True) for e in incoming],
        outgoing=[KGEdgeOut.model_validate(e, from_attributes=True) for e in outgoing],
    )
