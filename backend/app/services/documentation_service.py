"""Technical documentation generator from indexed repository intelligence."""

from collections import Counter
from typing import List

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.models.intelligence import CodeChunk, FileDependency, RepositoryFile
from app.models.repository import Repository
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
