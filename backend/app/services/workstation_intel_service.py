"""Stage 4, 6 & 7: Architecture simulator, Supply-Chain scanner, and Git Intelligence."""

from __future__ import annotations

from collections import defaultdict
from typing import Dict, List, Set

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.analysis import PullRequestReview
from app.models.intelligence import FileDependency, RepositoryFile
from app.models.knowledge_graph import KGEdge


async def scan_supply_chain(db: AsyncSession, repository_id: int) -> Dict[str, object]:
    """Inventory external dependencies and manifest files for supply-chain visibility."""
    deps = (
        await db.execute(
            select(FileDependency).where(
                FileDependency.repository_id == repository_id,
                FileDependency.is_internal.is_(False),
            )
        )
    ).scalars().all()
    files = (
        await db.execute(
            select(RepositoryFile).where(RepositoryFile.repository_id == repository_id)
        )
    ).scalars().all()

    manifests = [
        f.file_path
        for f in files
        if f.file_path.split("/")[-1].lower()
        in {"package.json", "package-lock.json", "requirements.txt", "pyproject.toml", "cargo.toml"}
    ]
    packages = sorted({d.target_module.split("/")[0].split(".")[0] for d in deps if d.target_module})
    return {
        "repository_id": repository_id,
        "manifest_files": manifests,
        "external_package_count": len(packages),
        "external_packages": packages[:60],
    }


def _find_cycles(adj: Dict[str, Set[str]]) -> List[List[str]]:
    cycles: List[List[str]] = []
    visited: Set[str] = set()
    on_stack: Set[str] = set()
    stack: List[str] = []

    def dfs(u: str) -> None:
        if len(cycles) >= 10:
            return
        visited.add(u)
        on_stack.add(u)
        stack.append(u)
        for v in sorted(adj.get(u, ())):
            if v in on_stack:
                idx = stack.index(v)
                cycles.append(stack[idx:] + [v])
            elif v not in visited:
                dfs(v)
        stack.pop()
        on_stack.discard(u)

    for node in sorted(adj.keys()):
        if node not in visited:
            dfs(node)
    return cycles


async def simulate_architecture_change(
    db: AsyncSession,
    repository_id: int,
    add_edges: List[Dict[str, str]],
    remove_edges: List[Dict[str, str]],
) -> Dict[str, object]:
    """Simulate hypothetical edge additions/removals on a copy of the KG without mutating DB."""
    edges = (
        await db.execute(
            select(KGEdge).where(
                KGEdge.repository_id == repository_id,
                KGEdge.edge_type == "IMPORTS",
            )
        )
    ).scalars().all()

    adj: Dict[str, Set[str]] = defaultdict(set)
    for e in edges:
        adj[e.source_key].add(e.target_key)

    baseline_cycles = _find_cycles(adj)

    for rem in remove_edges:
        s, t = rem.get("source", ""), rem.get("target", "")
        if s in adj:
            adj[s].discard(t)
    for add in add_edges:
        s, t = add.get("source", ""), add.get("target", "")
        if s and t:
            adj[s].add(t)

    simulated_cycles = _find_cycles(adj)
    return {
        "repository_id": repository_id,
        "hypothetical": True,
        "baseline_cycle_count": len(baseline_cycles),
        "simulated_cycle_count": len(simulated_cycles),
        "simulated_cycles": simulated_cycles,
    }


async def suggest_commit_message(diff_text: str) -> Dict[str, str]:
    """Generate a deterministic Conventional Commit message from a unified diff."""
    files = [
        line[6:].strip()
        for line in diff_text.splitlines()
        if line.startswith("+++ b/")
    ]
    if any("test" in f.lower() for f in files):
        ctype = "test"
    elif any(f.lower().endswith(".md") for f in files):
        ctype = "docs"
    elif "fix" in diff_text.lower() or "bug" in diff_text.lower():
        ctype = "fix"
    else:
        ctype = "feat"

    scope = files[0].split("/")[0] if files else "core"
    return {
        "commit_message": f"{ctype}({scope}): update {', '.join(files[:3]) or 'changes'}",
        "files_detected": ", ".join(files[:10]),
    }


async def generate_changelog_from_reviews(
    db: AsyncSession, repository_id: int
) -> Dict[str, object]:
    """Build release notes / changelog markdown from stored PR reviews."""
    reviews = (
        await db.execute(
            select(PullRequestReview)
            .where(PullRequestReview.repository_id == repository_id)
            .order_by(PullRequestReview.created_at.desc())
            .limit(20)
        )
    ).scalars().all()
    lines = ["# Release Notes & Changelog", ""]
    for r in reviews:
        lines.append(f"- **PR #{r.pr_number}** ({r.risk_level}): {r.pr_title}")
    if not reviews:
        lines.append("- No pull request reviews recorded yet.")
    return {"repository_id": repository_id, "changelog_markdown": "\n".join(lines)}
