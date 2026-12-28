"""Sandboxed Autonomous AI Agent orchestration grounded in the Knowledge Graph."""

from __future__ import annotations

import json
import re
from typing import List

from openai import AsyncOpenAI
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.models.agent_run import AgentRun
from app.models.analysis import AnalysisFinding
from app.models.intelligence import RepositoryFile
from app.models.knowledge_graph import KGEdge, KGNode
from app.models.repository import Repository
from app.models.security_docs import SecurityFinding
from app.schemas.agent import (
    AgentRole,
    AgentRunResponse,
    AgentToolStep,
    SandboxedPatchProposal,
)
from app.services.behavioral_service import get_behavioral_overview
from app.services.retrieval_service import retrieve_repository_context

TOKEN_RE = re.compile(r"[a-zA-Z_][a-zA-Z0-9_]{2,}")


def _to_response(row: AgentRun) -> AgentRunResponse:
    return AgentRunResponse(
        id=row.id,
        repository_id=row.repository_id,
        agent_role=row.agent_role,
        goal=row.goal,
        status=row.status,
        steps=[AgentToolStep(**s) for s in json.loads(row.steps_json or "[]")],
        proposed_patches=[
            SandboxedPatchProposal(**p)
            for p in json.loads(row.proposed_patches_json or "[]")
        ],
        final_summary=row.final_summary,
        permission_tier=row.permission_tier,
        approval_status=row.approval_status,
        estimated_tokens=row.estimated_tokens,
        created_at=row.created_at,
    )


async def execute_agent_run(
    db: AsyncSession,
    repo: Repository,
    agent_role: AgentRole,
    goal: str,
    max_steps: int,
    settings: Settings,
) -> AgentRunResponse:
    """Run a bounded, read-only tool loop and return sandboxed recommendations."""
    file_count = len(
        (
            await db.execute(
                select(RepositoryFile.id).where(RepositoryFile.repository_id == repo.id)
            )
        )
        .scalars()
        .all()
    )
    if file_count == 0:
        row = AgentRun(
            repository_id=repo.id,
            agent_role=agent_role,
            goal=goal,
            status="needs_indexing",
            steps_json="[]",
            proposed_patches_json="[]",
            final_summary="Repository has no indexed files yet. Index the repository before launching an autonomous agent.",
        )
        db.add(row)
        await db.commit()
        await db.refresh(row)
        return _to_response(row)

    steps: List[AgentToolStep] = []
    keywords = [w.lower() for w in TOKEN_RE.findall(goal)][:6]

    # Step 1: Query Knowledge Graph
    kg_nodes = (
        await db.execute(
            select(KGNode).where(KGNode.repository_id == repo.id).limit(200)
        )
    ).scalars().all()
    matched_nodes = [
        n
        for n in kg_nodes
        if any(k in (n.name or "").lower() or k in (n.file_path or "").lower() for k in keywords)
    ][:10]
    if not matched_nodes:
        matched_nodes = kg_nodes[:8]

    matched_keys = {n.node_key for n in matched_nodes}
    kg_edges = (
        await db.execute(
            select(KGEdge).where(KGEdge.repository_id == repo.id).limit(300)
        )
    ).scalars().all()
    rel_edges = [
        e for e in kg_edges if e.source_key in matched_keys or e.target_key in matched_keys
    ][:10]

    steps.append(
        AgentToolStep(
            step_index=1,
            tool_name="search_knowledge_graph",
            tool_input=f"keywords={keywords}",
            observation=(
                f"Matched {len(matched_nodes)} KG node(s) and {len(rel_edges)} edge(s): "
                + ", ".join(n.node_key for n in matched_nodes[:5])
            ),
        )
    )

    # Step 2: Hybrid Code Retrieval
    retrieval = await retrieve_repository_context(
        db=db,
        repository_id=repo.id,
        query=goal,
        top_k=6,
        include_dependencies=True,
        settings=settings,
    )
    if len(steps) < max_steps:
        steps.append(
            AgentToolStep(
                step_index=len(steps) + 1,
                tool_name="retrieve_code_evidence",
                tool_input=goal[:120],
                observation=(
                    f"Retrieved {len(retrieval.results)} code chunk(s): "
                    + ", ".join(
                        f"{c.file_path}:{c.start_line}-{c.end_line}"
                        for c in retrieval.results[:4]
                    )
                ),
            )
        )

    # Step 3: Behavioral / Findings Inspection
    if len(steps) < max_steps:
        behavioral = await get_behavioral_overview(db, repo)
        bugs = (
            await db.execute(
                select(AnalysisFinding)
                .where(AnalysisFinding.repository_id == repo.id)
                .limit(10)
            )
        ).scalars().all()
        sec = (
            await db.execute(
                select(SecurityFinding)
                .where(SecurityFinding.repository_id == repo.id)
                .limit(10)
            )
        ).scalars().all()
        steps.append(
            AgentToolStep(
                step_index=len(steps) + 1,
                tool_name="inspect_behavioral_and_findings",
                tool_input=f"role={agent_role}",
                observation=(
                    f"Behavioral hotspots={len(behavioral.complexity_hotspots)}, "
                    f"bug_findings={len(bugs)}, security_findings={len(sec)}"
                ),
            )
        )

    # Step 4: Synthesis & Sandboxed Patch Proposal (never mutates host files)
    proposals: List[SandboxedPatchProposal] = []
    final_summary = ""

    if settings.openai_configured and retrieval.results:
        client = AsyncOpenAI(api_key=settings.openai_api_key)
        prompt = (
            f"You are CODEATLAS {agent_role}. Goal: {goal}\n\n"
            f"Tool Observations:\n"
            + "\n".join(f"- {s.tool_name}: {s.observation}" for s in steps)
            + f"\n\nCode Evidence:\n{retrieval.context_text[:4000]}\n\n"
            "Return JSON with:\n"
            '- "summary": concise evidence-backed engineering plan\n'
            '- "patches": array of {file_path, rationale, diff_preview} (review-only, max 2)'
        )
        resp = await client.chat.completions.create(
            model=settings.openai_chat_model,
            messages=[{"role": "user", "content": prompt}],
            temperature=0.2,
            response_format={"type": "json_object"},
        )
        raw = resp.choices[0].message.content or "{}"
        try:
            parsed = json.loads(raw)
            final_summary = str(parsed.get("summary") or raw)
            for p in parsed.get("patches", [])[:2]:
                proposals.append(
                    SandboxedPatchProposal(
                        file_path=str(p.get("file_path") or ""),
                        rationale=str(p.get("rationale") or ""),
                        diff_preview=str(p.get("diff_preview") or ""),
                        applied_to_host=False,
                    )
                )
        except json.JSONDecodeError:
            final_summary = raw
    else:
        ev_files = [c.file_path for c in retrieval.results[:4]] or [
            n.file_path for n in matched_nodes[:4] if n.file_path
        ]
        final_summary = (
            f"[{agent_role}] Deterministic tool analysis completed for `{repo.full_name}` "
            f"(OpenAI key not configured for LLM patch synthesis). "
            f"Target files identified: {', '.join(ev_files) if ev_files else 'none'}. "
            f"All proposed actions remain sandboxed and review-only."
        )
        if ev_files:
            proposals.append(
                SandboxedPatchProposal(
                    file_path=ev_files[0],
                    rationale="Primary target identified by Knowledge Graph & hybrid retrieval.",
                    diff_preview=f"# Review-only placeholder for {ev_files[0]}\n# Configure OPENAI_API_KEY to synthesize concrete diff hunks.",
                    applied_to_host=False,
                )
            )

    if len(steps) < max_steps:
        steps.append(
            AgentToolStep(
                step_index=len(steps) + 1,
                tool_name="sandboxed_patch_proposal",
                tool_input=f"proposals={len(proposals)}",
                observation="Generated review-only proposals (applied_to_host=False).",
            )
        )

    est_tokens = max(50, (len(goal) + len(final_summary) + len(retrieval.context_text[:4000])) // 4)
    row = AgentRun(
        repository_id=repo.id,
        agent_role=agent_role,
        goal=goal,
        status="completed",
        steps_json=json.dumps([s.model_dump() for s in steps]),
        proposed_patches_json=json.dumps([p.model_dump() for p in proposals]),
        final_summary=final_summary,
        permission_tier="proposed_modifications" if proposals else "read_only",
        approval_status="pending_approval" if proposals else "approved",
        estimated_tokens=est_tokens,
    )
    db.add(row)
    await db.commit()
    await db.refresh(row)
    return _to_response(row)


async def list_agent_runs(db: AsyncSession, repo_id: int) -> List[AgentRunResponse]:
    rows = (
        (
            await db.execute(
                select(AgentRun)
                .where(AgentRun.repository_id == repo_id)
                .order_by(AgentRun.created_at.desc(), AgentRun.id.desc())
            )
        )
        .scalars()
        .all()
    )
    return [_to_response(r) for r in rows]


async def review_agent_run_approval(
    db: AsyncSession, repo_id: int, run_id: int, decision: str
) -> AgentRunResponse:
    row = (
        await db.execute(
            select(AgentRun).where(
                AgentRun.repository_id == repo_id, AgentRun.id == run_id
            )
        )
    ).scalar_one_or_none()
    if row is None:
        from fastapi import HTTPException, status

        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Agent run not found."
        )
    row.approval_status = decision
    await db.commit()
    await db.refresh(row)
    return _to_response(row)
