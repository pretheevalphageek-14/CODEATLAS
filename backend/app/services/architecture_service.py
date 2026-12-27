"""Architecture graph construction and circular dependency detection."""

from collections import defaultdict
import posixpath
from pathlib import PurePosixPath
from typing import Dict, List, Optional, Set, Tuple

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.intelligence import CodeChunk, FileDependency, RepositoryFile
from app.schemas.architecture import (
    ArchitectureEdge,
    ArchitectureGraphResponse,
    ArchitectureNode,
    CircularDependency,
)


def _resolve_internal_target(
    target_module: str, source_path: str, known_paths: Set[str]
) -> Optional[str]:
    """Attempt to resolve an import module string to an indexed repository file path."""
    if not target_module:
        return None

    parent = posixpath.dirname(source_path)
    is_relative = target_module.startswith(".")

    if target_module in (".", "..") or target_module.startswith(("./", "../")):
        # JavaScript / TypeScript relative path
        bases = [posixpath.normpath(posixpath.join(parent, target_module))]
    elif is_relative:
        # Python relative import: one dot is the current package, each extra dot goes up
        rest = target_module.lstrip(".")
        for _ in range(len(target_module) - len(rest) - 1):
            parent = posixpath.dirname(parent)
        bases = [posixpath.join(parent, rest.replace(".", "/"))]
    else:
        # Alias (@/x) or absolute module; keep dotted file names such as "user.service"
        name = target_module.removeprefix("@/")
        bases = [name, name.replace(".", "/")]

    candidates: List[str] = []
    for base in bases:
        base = "" if base == "." else base.rstrip("/")
        prefix = f"{base}/" if base else ""
        if base:
            candidates.append(base)
            candidates.extend(f"{base}{ext}" for ext in (".py", ".ts", ".tsx", ".js", ".jsx"))
        candidates.extend(
            f"{prefix}{index}"
            for index in ("__init__.py", "index.ts", "index.tsx", "index.js", "index.jsx")
        )

    for cand in candidates:
        if cand in known_paths:
            return cand
        if not is_relative:
            # Match whole path segments only, so "api" never matches "myapi"
            for path in sorted(known_paths):
                if path.endswith(f"/{cand}"):
                    return path
    return None


def _detect_cycles(adjacency: Dict[str, List[str]]) -> List[List[str]]:
    """Find simple circular dependency cycles using DFS."""
    visited: Set[str] = set()
    stack: Set[str] = set()
    path: List[str] = []
    cycles: List[List[str]] = []
    seen_signatures: Set[Tuple[str, ...]] = set()

    def dfs(node: str) -> None:
        visited.add(node)
        stack.add(node)
        path.append(node)
        for neighbor in adjacency.get(node, []):
            if neighbor not in visited:
                dfs(neighbor)
            elif neighbor in stack:
                idx = path.index(neighbor)
                cycle = path[idx:] + [neighbor]
                sig = tuple(sorted(set(cycle)))
                if sig not in seen_signatures and len(cycles) < 10:
                    seen_signatures.add(sig)
                    cycles.append(cycle)
        path.pop()
        stack.remove(node)

    for n in list(adjacency.keys()):
        if n not in visited:
            dfs(n)
    return cycles


async def build_architecture_graph(
    db: AsyncSession, repository_id: int
) -> ArchitectureGraphResponse:
    """Construct file/module architecture graph from indexed files and dependencies."""
    files = (
        await db.execute(
            select(RepositoryFile).where(RepositoryFile.repository_id == repository_id)
        )
    ).scalars().all()

    if not files:
        return ArchitectureGraphResponse(
            repository_id=repository_id,
            nodes=[],
            edges=[],
            circular_dependencies=[],
            modules=[],
        )

    chunks = (
        await db.execute(
            select(CodeChunk).where(CodeChunk.repository_id == repository_id)
        )
    ).scalars().all()
    symbol_counts: Dict[str, int] = defaultdict(int)
    for c in chunks:
        symbol_counts[c.file_path] += 1

    deps = (
        await db.execute(
            select(FileDependency).where(
                FileDependency.repository_id == repository_id,
                FileDependency.is_internal.is_(True),
            )
        )
    ).scalars().all()

    known_paths = {f.file_path for f in files}
    modules_set: Set[str] = set()
    nodes: List[ArchitectureNode] = []

    for f in files[:150]:
        parts = PurePosixPath(f.file_path).parts
        module = parts[0] if len(parts) > 1 else "root"
        modules_set.add(module)
        nodes.append(
            ArchitectureNode(
                id=f.file_path,
                label=PurePosixPath(f.file_path).name,
                module=module,
                language=f.language,
                line_count=f.line_count,
                symbol_count=symbol_counts.get(f.file_path, 0),
            )
        )

    node_ids = {n.id for n in nodes}
    edges: List[ArchitectureEdge] = []
    seen_edges: Set[Tuple[str, str]] = set()
    adjacency: Dict[str, List[str]] = defaultdict(list)

    for d in deps:
        if d.source_path not in node_ids:
            continue
        resolved = d.resolved_path or _resolve_internal_target(
            d.target_module, d.source_path, known_paths
        )
        if resolved and resolved in node_ids and resolved != d.source_path:
            key = (d.source_path, resolved)
            if key not in seen_edges:
                seen_edges.add(key)
                adjacency[d.source_path].append(resolved)
                edges.append(
                    ArchitectureEdge(
                        id=f"{d.source_path}->{resolved}",
                        source=d.source_path,
                        target=resolved,
                        relationship="direct" if d.resolved_path else "inferred",
                        label=d.dependency_type,
                    )
                )

    cycles = [CircularDependency(cycle=c) for c in _detect_cycles(adjacency)]

    return ArchitectureGraphResponse(
        repository_id=repository_id,
        nodes=nodes,
        edges=edges,
        circular_dependencies=cycles,
        modules=sorted(modules_set),
    )
