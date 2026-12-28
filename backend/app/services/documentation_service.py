"""Technical documentation generator from indexed repository intelligence."""

from collections import Counter
import json
from typing import List

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.models.intelligence import CodeChunk, FileDependency, RepositoryFile
from app.models.knowledge_graph import KGEdge
from app.models.repository import Repository
from app.models.reverse_engineering import ReverseEngineeringReport
from app.models.security_docs import GeneratedDocument


async def generate_repository_documentation(
    db: AsyncSession,
    repo: Repository,
    doc_type: str,
    settings: Settings,
) -> GeneratedDocument:
    """Generate structured Markdown documentation from real indexed repository metadata."""
    files = (
        await db.execute(
            select(RepositoryFile).where(RepositoryFile.repository_id == repo.id)
        )
    ).scalars().all()
    chunks = (
        await db.execute(
            select(CodeChunk).where(CodeChunk.repository_id == repo.id).limit(40)
        )
    ).scalars().all()
    deps = (
        await db.execute(
            select(FileDependency)
            .where(FileDependency.repository_id == repo.id)
            .limit(40)
        )
    ).scalars().all()

    lang_counts = Counter(f.language for f in files)
    lang_summary = (
        "\n".join(f"- **{lang}**: {count} file(s)" for lang, count in lang_counts.most_common())
        or "- No indexed files yet. Run indexing to populate language breakdown."
    )

    symbols_md = (
        "\n".join(
            f"- `{c.symbol_name}` ({c.symbol_type}) — `{c.file_path}:{c.start_line}-{c.end_line}`"
            for c in chunks[:20]
        )
        or "- No AST symbols extracted yet."
    )

    deps_md = (
        "\n".join(
            f"- `{d.source_path}` → `{d.target_module}` ({'internal' if d.is_internal else 'external'})"
            for d in deps[:20]
        )
        or "- No dependencies extracted yet."
    )

    title_map = {
        "readme": f"{repo.name} — README",
        "architecture": f"{repo.name} — Architecture Guide",
        "api": f"{repo.name} — API & Symbols Reference",
        "module": f"{repo.name} — Module Overview",
        "onboarding": f"{repo.name} — Developer Onboarding Guide",
    }
    title = title_map.get(doc_type, f"{repo.name} Documentation")

    sections: List[str] = [
        f"# {title}",
        "",
        f"**Repository:** `{repo.full_name}`  ",
        f"**Branch:** `{repo.selected_branch}`  ",
        f"**Indexed Files:** {len(files)}",
        "",
    ]

    if repo.description:
        sections.extend(["## Overview", "", repo.description, ""])

    sections.extend(["## Language Breakdown", "", lang_summary, ""])

    if doc_type in {"architecture", "module", "onboarding"}:
        sections.extend(["## Internal & External Dependencies", "", deps_md, ""])

    if doc_type in {"api", "module", "readme"}:
        sections.extend(["## Key Extracted Symbols", "", symbols_md, ""])

    kg_edges = (
        await db.execute(
            select(KGEdge).where(KGEdge.repository_id == repo.id).limit(200)
        )
    ).scalars().all()
    if kg_edges and doc_type in {"architecture", "module", "onboarding"}:
        deg: Counter[str] = Counter()
        for e in kg_edges:
            if e.source_key.startswith("file:"):
                deg[e.source_key.removeprefix("file:")] += 1
            if e.target_key.startswith("file:"):
                deg[e.target_key.removeprefix("file:")] += 1
        hub_lines = [f"- `{fp}` ({cnt} KG connections)" for fp, cnt in deg.most_common(8)]
        if hub_lines:
            sections.extend(["## Knowledge Graph Hub Modules", "", *hub_lines, ""])

    latest_re = (
        await db.execute(
            select(ReverseEngineeringReport)
            .where(
                ReverseEngineeringReport.repository_id == repo.id,
                ReverseEngineeringReport.status == "completed",
            )
            .order_by(ReverseEngineeringReport.id.desc())
            .limit(1)
        )
    ).scalar_one_or_none()
    if latest_re:
        endpoints = json.loads(latest_re.api_endpoints_json or "[]")[:15]
        models = json.loads(latest_re.database_models_json or "[]")[:15]
        if endpoints and doc_type in {"api", "architecture", "readme"}:
            ep_lines = [
                f"- `{e.get('method')} {e.get('path')}` (`{e.get('file_path')}:{e.get('line_number')}`)"
                for e in endpoints
            ]
            sections.extend(["## Discovered API Endpoints", "", *ep_lines, ""])
        if models and doc_type in {"architecture", "module", "readme"}:
            m_lines = [
                f"- **{m.get('model_name')}** ({m.get('orm')}) — `{m.get('file_path')}`"
                for m in models
            ]
            sections.extend(["## Database Schema Models", "", *m_lines, ""])

    if doc_type == "onboarding":
        sections.extend(
            [
                "## Local Setup Checklist",
                "",
                f"1. Clone `{repo.html_url}` and checkout `{repo.selected_branch}`.",
                "2. Review the dependency list above and install runtime requirements.",
                "3. Explore key entrypoints listed in the indexed files.",
                "",
            ]
        )

    markdown = "\n".join(sections)

    doc = GeneratedDocument(
        repository_id=repo.id,
        doc_type=doc_type,
        title=title,
        content_markdown=markdown,
    )
    db.add(doc)
    await db.commit()
    await db.refresh(doc)
    return doc
