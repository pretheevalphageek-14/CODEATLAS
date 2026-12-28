"""Transparent developer analytics and repository health scoring."""

from collections import Counter
from typing import Dict, List, Optional

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.analysis import AnalysisFinding
from app.models.intelligence import CodeChunk, RepositoryFile
from app.models.knowledge_graph import KGEdge, KGNode
from app.models.security_docs import SecurityFinding
from app.schemas.security_docs import (
    CouplingHotspotOut,
    GlobalAnalyticsOverview,
    RepositoryAnalyticsOut,
    RepositoryCouplingAnalyticsOut,
)
from app.services.architecture_service import build_architecture_graph
from app.services.repository_service import list_accessible_repositories

HEALTH_FORMULA = (
    "100 - min(45, critical*15 + high*8 + medium*3 + low*1) - min(15, circular_deps*5)"
)


async def compute_repository_analytics(
    db: AsyncSession, repository_id: int
) -> RepositoryAnalyticsOut:
    """Compute transparent health, complexity, and issue metrics for a repository."""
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

    bugs = (
        await db.execute(
            select(AnalysisFinding).where(
                AnalysisFinding.repository_id == repository_id
            )
        )
    ).scalars().all()

    sec = (
        await db.execute(
            select(SecurityFinding).where(
                SecurityFinding.repository_id == repository_id
            )
        )
    ).scalars().all()

    arch = await build_architecture_graph(db, repository_id)
    cycles_count = len(arch.circular_dependencies)

    total_lines = sum(f.line_count for f in files)
    avg_lines = (
        round(
            sum(c.end_line - c.start_line + 1 for c in chunks) / len(chunks),
            1,
        )
        if chunks
        else 0.0
    )

    bug_counts = dict(Counter(b.severity for b in bugs))
    sec_counts = dict(Counter(s.severity for s in sec))
    lang_dist = dict(Counter(f.language for f in files))

    health_score: Optional[int] = None
    if files:
        all_issues = list(bugs) + list(sec)
        c_crit = sum(1 for i in all_issues if i.severity == "critical")
        c_high = sum(1 for i in all_issues if i.severity == "high")
        c_med = sum(1 for i in all_issues if i.severity == "medium")
        c_low = sum(1 for i in all_issues if i.severity == "low")
        issue_penalty = min(45, c_crit * 15 + c_high * 8 + c_med * 3 + c_low * 1)
        cycle_penalty = min(15, cycles_count * 5)
        health_score = max(0, 100 - issue_penalty - cycle_penalty)

    return RepositoryAnalyticsOut(
        repository_id=repository_id,
        health_score=health_score,
        health_formula=HEALTH_FORMULA,
        indexed_files=len(files),
        total_lines=total_lines,
        total_chunks=len(chunks),
        avg_lines_per_symbol=avg_lines,
        bug_counts_by_severity=bug_counts,
        security_counts_by_severity=sec_counts,
        circular_dependencies_count=cycles_count,
        language_distribution=lang_dist,
    )


async def compute_global_analytics(
    db: AsyncSession, user_id: Optional[int]
) -> GlobalAnalyticsOverview:
    """Aggregate real metrics across all accessible repositories."""
    repos = await list_accessible_repositories(db, user_id)
    if not repos:
        return GlobalAnalyticsOverview(
            total_repositories=0,
            total_indexed_files=0,
            total_detected_issues=0,
            average_health_score=None,
        )

    repo_ids = [r.id for r in repos]
    indexed_files = (
        await db.execute(
            select(func.count(RepositoryFile.id)).where(
                RepositoryFile.repository_id.in_(repo_ids)
            )
        )
    ).scalar_one()
    bug_count = (
        await db.execute(
            select(func.count(AnalysisFinding.id)).where(
                AnalysisFinding.repository_id.in_(repo_ids)
            )
        )
    ).scalar_one()
    sec_count = (
        await db.execute(
            select(func.count(SecurityFinding.id)).where(
                SecurityFinding.repository_id.in_(repo_ids)
            )
        )
    ).scalar_one()

    scores: List[int] = []
    for r in repos[:20]:
        a = await compute_repository_analytics(db, r.id)
        if a.health_score is not None:
            scores.append(a.health_score)

    avg_score = round(sum(scores) / len(scores)) if scores else None
    return GlobalAnalyticsOverview(
        total_repositories=len(repos),
        total_indexed_files=indexed_files,
        total_detected_issues=bug_count + sec_count,
        average_health_score=avg_score,
    )


async def compute_coupling_analytics(
    db: AsyncSession, repository_id: int
) -> RepositoryCouplingAnalyticsOut:
    """Compute Knowledge Graph fan-in/fan-out coupling and technical debt indicators."""
    files = (
        await db.execute(
            select(RepositoryFile).where(RepositoryFile.repository_id == repository_id)
        )
    ).scalars().all()
    nodes = (
        await db.execute(
            select(KGNode).where(KGNode.repository_id == repository_id)
        )
    ).scalars().all()
    edges = (
        await db.execute(
            select(KGEdge).where(KGEdge.repository_id == repository_id)
        )
    ).scalars().all()

    fan_in: Counter[str] = Counter()
    fan_out: Counter[str] = Counter()
    for e in edges:
        if e.source_key.startswith("file:") and e.target_key.startswith("file:"):
            src = e.source_key.removeprefix("file:")
            tgt = e.target_key.removeprefix("file:")
            if src != tgt:
                fan_out[src] += 1
                fan_in[tgt] += 1

    all_paths = {f.file_path for f in files} | set(fan_in.keys()) | set(fan_out.keys())
    hotspots: List[CouplingHotspotOut] = []
    for fp in all_paths:
        fi = fan_in.get(fp, 0)
        fo = fan_out.get(fp, 0)
        if fi + fo > 0:
            hotspots.append(
                CouplingHotspotOut(
                    file_path=fp,
                    fan_in=fi,
                    fan_out=fo,
                    total_coupling=fi + fo,
                )
            )
    hotspots.sort(key=lambda h: (-h.total_coupling, -h.fan_in, h.file_path))

    avg_coupling = (
        round(sum(h.total_coupling for h in hotspots) / len(hotspots), 2)
        if hotspots
        else 0.0
    )

    debt_indicators: List[str] = []
    large_files = [f for f in files if f.line_count >= 300]
    if large_files:
        debt_indicators.append(
            f"{len(large_files)} file(s) exceed 300 lines and may benefit from modularization."
        )
    high_coupling = [h for h in hotspots if h.total_coupling >= 5]
    if high_coupling:
        debt_indicators.append(
            f"{len(high_coupling)} high-coupling hub file(s) have >= 5 Knowledge Graph connections."
        )
    if not debt_indicators and files:
        debt_indicators.append("No elevated structural coupling or file-size debt detected.")

    return RepositoryCouplingAnalyticsOut(
        repository_id=repository_id,
        total_kg_nodes=len(nodes),
        total_kg_edges=len(edges),
        average_coupling=avg_coupling,
        top_coupled_files=hotspots[:12],
        technical_debt_indicators=debt_indicators,
    )
