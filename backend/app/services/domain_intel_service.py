"""Stage 8 & 11: API Explorer, Database Intelligence, Codebase History, and Project Comparison."""

from __future__ import annotations

import json
from typing import Dict, List

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.agent_run import AgentRun
from app.models.analysis import PullRequestReview
from app.models.intelligence import CodeChunk, IndexingJob, RepositoryFile
from app.models.knowledge_graph import KGEdge, KGNode
from app.models.repository import Repository
from app.models.reverse_engineering import ReverseEngineeringReport
from app.services.analytics_service import compute_repository_analytics


async def get_api_explorer_data(db: AsyncSession, repository_id: int) -> Dict[str, object]:
    """Return discovered API endpoints and an OpenAPI 3.1 skeleton."""
    report = (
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
    endpoints = json.loads(report.api_endpoints_json or "[]") if report else []

    paths: Dict[str, Dict[str, object]] = {}
    for ep in endpoints:
        p = str(ep.get("path", "/"))
        m = str(ep.get("method", "GET")).lower()
        paths.setdefault(p, {})[m] = {
            "summary": ep.get("handler", "handler"),
            "responses": {"200": {"description": "OK"}},
        }

    openapi_spec = {
        "openapi": "3.1.0",
        "info": {"title": f"Repository {repository_id} API", "version": "1.0.0"},
        "paths": paths,
    }
    return {
        "repository_id": repository_id,
        "endpoint_count": len(endpoints),
        "endpoints": endpoints,
        "openapi_spec": openapi_spec,
    }


async def get_database_intelligence(db: AsyncSession, repository_id: int) -> Dict[str, object]:
    """Return discovered ORM/SQL models and table relationships."""
    report = (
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
    models = json.loads(report.database_models_json or "[]") if report else []
    return {
        "repository_id": repository_id,
        "model_count": len(models),
        "models": models,
    }


async def get_codebase_history(db: AsyncSession, repository_id: int) -> Dict[str, object]:
    """Aggregate indexing, reverse engineering, agent, and PR events into a timeline."""
    events: List[Dict[str, object]] = []

    jobs = (
        await db.execute(
            select(IndexingJob).where(IndexingJob.repository_id == repository_id).limit(15)
        )
    ).scalars().all()
    for j in jobs:
        events.append(
            {
                "kind": "indexing",
                "title": f"Index #{j.id} ({j.branch}) — {j.status}",
                "detail": f"{j.processed_files} files, {j.chunks_created} chunks",
                "timestamp": j.created_at.isoformat() if j.created_at else "",
            }
        )

    reports = (
        await db.execute(
            select(ReverseEngineeringReport)
            .where(ReverseEngineeringReport.repository_id == repository_id)
            .limit(15)
        )
    ).scalars().all()
    for r in reports:
        events.append(
            {
                "kind": "reverse_engineering",
                "title": f"Studio {r.scan_mode}",
                "detail": r.summary,
                "timestamp": r.created_at.isoformat() if r.created_at else "",
            }
        )

    runs = (
        await db.execute(
            select(AgentRun).where(AgentRun.repository_id == repository_id).limit(15)
        )
    ).scalars().all()
    for a in runs:
        events.append(
            {
                "kind": "agent",
                "title": f"Agent {a.agent_role}",
                "detail": a.goal,
                "timestamp": a.created_at.isoformat() if a.created_at else "",
            }
        )

    reviews = (
        await db.execute(
            select(PullRequestReview)
            .where(PullRequestReview.repository_id == repository_id)
            .limit(15)
        )
    ).scalars().all()
    for pr in reviews:
        events.append(
            {
                "kind": "review",
                "title": f"PR #{pr.pr_number} ({pr.risk_level})",
                "detail": pr.pr_title,
                "timestamp": pr.created_at.isoformat() if pr.created_at else "",
            }
        )

    events.sort(key=lambda e: str(e.get("timestamp", "")), reverse=True)
    return {"repository_id": repository_id, "events": events[:50]}


async def compare_repositories(
    db: AsyncSession, repo_a: Repository, repo_b: Repository
) -> Dict[str, object]:
    """Compare two repositories across files, symbols, KG edges, and health score."""
    async def summarize(repo: Repository) -> Dict[str, object]:
        analytics = await compute_repository_analytics(db, repo.id)
        kg_nodes = len(
            (await db.execute(select(KGNode.id).where(KGNode.repository_id == repo.id)))
            .scalars()
            .all()
        )
        kg_edges = len(
            (await db.execute(select(KGEdge.id).where(KGEdge.repository_id == repo.id)))
            .scalars()
            .all()
        )
        return {
            "id": repo.id,
            "full_name": repo.full_name,
            "indexed_files": analytics.indexed_files,
            "total_lines": analytics.total_lines,
            "total_chunks": analytics.total_chunks,
            "health_score": analytics.health_score,
            "kg_nodes": kg_nodes,
            "kg_edges": kg_edges,
            "languages": analytics.language_distribution,
        }

    return {
        "repository_a": await summarize(repo_a),
        "repository_b": await summarize(repo_b),
    }
