"""Automated Testing and Safe Refactoring service grounded in AST chunks & Knowledge Graph."""

from __future__ import annotations

from collections import Counter, defaultdict
from typing import Dict, List, Set

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.intelligence import CodeChunk, RepositoryFile
from app.models.knowledge_graph import KGEdge
from app.models.repository import Repository
from app.schemas.testing_refactor import (
    GeneratedTestResponse,
    RefactoringOpportunity,
    RefactoringPlanResponse,
    TestGapItem,
    TestGapOverviewResponse,
)


def _is_test_file(path: str) -> bool:
    lower = path.lower()
    name = lower.split("/")[-1]
    return (
        "/tests/" in f"/{lower}"
        or "/__tests__/" in f"/{lower}"
        or name.startswith("test_")
        or name.endswith(("_test.py", ".test.ts", ".test.tsx", ".test.js", ".spec.ts", ".spec.tsx"))
    )


def _suggest_test_path(file_path: str, language: str) -> str:
    stem = file_path.rsplit(".", 1)[0]
    base_name = stem.split("/")[-1]
    if language.lower() == "python":
        return f"tests/test_{base_name}.py"
    return f"src/__tests__/{base_name}.test.ts"


async def analyze_test_gaps(
    db: AsyncSession, repo: Repository
) -> TestGapOverviewResponse:
    """Identify indexed source files lacking corresponding test files."""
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
        return TestGapOverviewResponse(
            repository_id=repo.id,
            status="needs_indexing",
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
    edges = list(
        (
            await db.execute(
                select(KGEdge).where(KGEdge.repository_id == repo.id)
            )
        )
        .scalars()
        .all()
    )

    symbol_counts = Counter(c.file_path for c in chunks)
    kg_degree: Counter[str] = Counter()
    for e in edges:
        if e.source_key.startswith("file:"):
            kg_degree[e.source_key.removeprefix("file:")] += 1
        if e.target_key.startswith("file:"):
            kg_degree[e.target_key.removeprefix("file:")] += 1

    test_files = [f for f in files if _is_test_file(f.file_path)]
    test_names = " ".join(f.file_path.lower() for f in test_files)

    source_files = [
        f
        for f in files
        if not _is_test_file(f.file_path)
        and f.language.lower() in {"python", "typescript", "javascript"}
    ]

    candidates: List[TestGapItem] = []
    for f in source_files:
        stem = f.file_path.rsplit(".", 1)[0].split("/")[-1].lower()
        if stem in {"__init__", "index", "config", "types"}:
            continue
        if stem not in test_names:
            sym_cnt = symbol_counts.get(f.file_path, 0)
            deg = kg_degree.get(f.file_path, 0)
            candidates.append(
                TestGapItem(
                    file_path=f.file_path,
                    language=f.language,
                    symbol_count=sym_cnt,
                    kg_degree=deg,
                    suggested_test_path=_suggest_test_path(f.file_path, f.language),
                    reason=f"{sym_cnt} symbol(s), {deg} KG connection(s), no matching test file detected.",
                )
            )

    candidates.sort(key=lambda c: (-c.kg_degree, -c.symbol_count, c.file_path))

    return TestGapOverviewResponse(
        repository_id=repo.id,
        status="completed",
        source_files_count=len(source_files),
        test_files_count=len(test_files),
        untested_candidates=candidates[:25],
    )


async def generate_test_skeleton(
    db: AsyncSession, repo: Repository, file_path: str
) -> GeneratedTestResponse:
    """Generate a deterministic, AST-grounded unit test skeleton for a source file."""
    file_row = (
        await db.execute(
            select(RepositoryFile).where(
                RepositoryFile.repository_id == repo.id,
                RepositoryFile.file_path == file_path,
            )
        )
    ).scalar_one_or_none()
    language = file_row.language if file_row else ("Python" if file_path.endswith(".py") else "TypeScript")

    chunks = list(
        (
            await db.execute(
                select(CodeChunk).where(
                    CodeChunk.repository_id == repo.id,
                    CodeChunk.file_path == file_path,
                )
            )
        )
        .scalars()
        .all()
    )
    symbols = [c.symbol_name for c in chunks if c.symbol_name][:12]
    suggested_path = _suggest_test_path(file_path, language)

    if language.lower() == "python":
        framework = "pytest"
        module_import = file_path.removesuffix(".py").replace("/", ".")
        lines = [
            f'"""Auto-generated pytest skeleton for `{file_path}`."""',
            "",
            "import pytest",
            f"# from {module_import} import {', '.join(symbols) if symbols else '...'}",
            "",
        ]
        for sym in symbols or ["target_behavior"]:
            safe = sym.replace(".", "_").lower()
            lines.extend(
                [
                    f"def test_{safe}_happy_path():",
                    f'    """Verify expected behavior of `{sym}`."""',
                    "    # Arrange / Act / Assert",
                    "    assert True",
                    "",
                ]
            )
    else:
        framework = "vitest"
        import_path = "./" + file_path.rsplit(".", 1)[0]
        lines = [
            f"// Auto-generated Vitest skeleton for {file_path}",
            'import { describe, expect, it } from "vitest";',
            f'// import {{ {", ".join(symbols) if symbols else "..."} }} from "{import_path}";',
            "",
            f'describe("{file_path}", () => {{',
        ]
        for sym in symbols or ["targetBehavior"]:
            lines.extend(
                [
                    f'  it("handles {sym} expected behavior", () => {{',
                    "    // Arrange / Act / Assert",
                    "    expect(true).toBe(true);",
                    "  });",
                ]
            )
        lines.append("});")

    return GeneratedTestResponse(
        repository_id=repo.id,
        source_file=file_path,
        suggested_test_path=suggested_path,
        framework=framework,
        covered_symbols=symbols,
        test_code="\n".join(lines),
    )


async def build_refactoring_plan(
    db: AsyncSession, repo: Repository
) -> RefactoringPlanResponse:
    """Identify safe refactoring opportunities grounded in file metrics and KG edges."""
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
        return RefactoringPlanResponse(
            repository_id=repo.id,
            status="needs_indexing",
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
    edges = list(
        (
            await db.execute(
                select(KGEdge).where(KGEdge.repository_id == repo.id)
            )
        )
        .scalars()
        .all()
    )

    sym_counts = Counter(c.file_path for c in chunks)
    dependents_map: Dict[str, Set[str]] = defaultdict(set)
    out_counts: Counter[str] = Counter()
    for e in edges:
        if e.source_key.startswith("file:") and e.target_key.startswith("file:"):
            src = e.source_key.removeprefix("file:")
            tgt = e.target_key.removeprefix("file:")
            if src != tgt:
                dependents_map[tgt].add(src)
                out_counts[src] += 1

    opportunities: List[RefactoringOpportunity] = []
    idx = 1

    for f in sorted(files, key=lambda x: -x.line_count):
        if f.line_count >= 300:
            deps = sorted(dependents_map.get(f.file_path, set()))
            opportunities.append(
                RefactoringOpportunity(
                    opportunity_id=f"REF-{idx:03d}",
                    title=f"Split large module ({f.line_count} lines)",
                    category="decomposition",
                    severity="medium",
                    file_path=f.file_path,
                    rationale=f"`{f.file_path}` has {f.line_count} lines and {sym_counts.get(f.file_path, 0)} extracted AST symbol(s).",
                    impacted_dependents=deps[:8],
                    safe_steps=[
                        f"Add characterization tests for `{f.file_path}` before extracting helpers.",
                        "Extract cohesive helper functions into a dedicated submodule.",
                        f"Re-export public symbols from `{f.file_path}` to keep {len(deps)} dependent(s) compatible.",
                    ],
                )
            )
            idx += 1

    for fp, deps in sorted(dependents_map.items(), key=lambda kv: -len(kv[1])):
        if len(deps) >= 4:
            opportunities.append(
                RefactoringOpportunity(
                    opportunity_id=f"REF-{idx:03d}",
                    title=f"Stabilize high-fan-in hub ({len(deps)} dependents)",
                    category="interface_boundary",
                    severity="low",
                    file_path=fp,
                    rationale=f"`{fp}` is imported or called by {len(deps)} files in the Knowledge Graph.",
                    impacted_dependents=sorted(deps)[:10],
                    safe_steps=[
                        "Define explicit typed interfaces/protocols for exported functions.",
                        "Avoid breaking signature changes without updating all dependents.",
                    ],
                )
            )
            idx += 1
            if idx > 15:
                break

    return RefactoringPlanResponse(
        repository_id=repo.id,
        status="completed",
        opportunities=opportunities[:15],
    )
