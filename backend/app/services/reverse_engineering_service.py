"""Reverse Engineering Studio service grounded in the shared Repository Knowledge Graph."""

from __future__ import annotations

import json
import re
from collections import Counter, defaultdict
from typing import Dict, List, Optional, Sequence, Set, Tuple

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.intelligence import CodeChunk, FileDependency, RepositoryFile
from app.models.knowledge_graph import KGEdge, KGNode
from app.models.repository import Repository
from app.models.reverse_engineering import ReverseEngineeringReport
from app.schemas.reverse_engineering import (
    ArchitectureLayerSummary,
    ArchitectureReconstruction,
    DatabaseModelSummary,
    DiscoveredEndpoint,
    ExecutionFlowTrace,
    ForensicFinding,
    ReverseEngineeringReportResponse,
    ScanMode,
    TechStackItem,
)

ENTRY_POINT_NAMES = {
    "main.py",
    "app.py",
    "server.py",
    "manage.py",
    "index.ts",
    "index.tsx",
    "index.js",
    "server.ts",
    "app.ts",
    "page.tsx",
    "layout.tsx",
    "lib.rs",
    "main.rs",
    "main.go",
}

FASTAPI_ROUTE_RE = re.compile(
    r"""@(?:router|app)\.(get|post|put|delete|patch|options|head)\(\s*["']([^"']+)["']""",
    re.IGNORECASE,
)
EXPRESS_ROUTE_RE = re.compile(
    r"""(?:app|router)\.(get|post|put|delete|patch)\(\s*["']([^"']+)["']""",
    re.IGNORECASE,
)
NEXT_ROUTE_HANDLER_RE = re.compile(
    r"""export\s+(?:async\s+)?function\s+(GET|POST|PUT|DELETE|PATCH)\s*\("""
)
PY_DEF_RE = re.compile(r"""(?:async\s+)?def\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\(""")
SQLALCHEMY_CLASS_RE = re.compile(
    r"""class\s+([A-Z][A-Za-z0-9_]*)\s*\([^)]*\bBase\b[^)]*\)\s*:"""
)
TABLENAME_RE = re.compile(r"""__tablename__\s*=\s*["']([^"']+)["']""")
MAPPED_COL_RE = re.compile(r"""^\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*:\s*Mapped\[""", re.MULTILINE)
PRISMA_MODEL_RE = re.compile(r"""model\s+([A-Z][A-Za-z0-9_]*)\s*\{""")
SQL_TABLE_RE = re.compile(
    r"""CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?[`"']?([a-zA-Z_][a-zA-Z0-9_]*)[`"']?""",
    re.IGNORECASE,
)


def _classify_layer(file_path: str) -> str:
    lower = file_path.lower()
    parts = set(lower.split("/"))
    if "tests" in parts or "__tests__" in parts or lower.endswith(("_test.py", ".test.ts", ".test.tsx")):
        return "tests"
    if "api" in parts or "routes" in parts or "controllers" in parts:
        return "api"
    if "services" in parts or "workers" in parts:
        return "services"
    if "models" in parts or "entities" in parts or "database" in parts:
        return "models"
    if "schemas" in parts:
        return "schemas"
    if "components" in parts or "app" in parts or "pages" in parts:
        return "ui"
    if "core" in parts or "lib" in parts or "utils" in parts or "store" in parts:
        return "core"
    return "other"


def _fingerprint_tech_stack(
    files: Sequence[RepositoryFile],
    chunks: Sequence[CodeChunk],
    deps: Sequence[FileDependency],
) -> List[TechStackItem]:
    items: Dict[Tuple[str, str], Set[str]] = defaultdict(set)
    lang_counts = Counter(f.language for f in files if f.language)
    for lang, count in lang_counts.most_common():
        items[(lang, "Language")].add(f"{count} indexed file(s)")

    file_names = {f.file_path.split("/")[-1].lower(): f.file_path for f in files}
    if "package.json" in file_names:
        items[("Node.js / npm", "Runtime & Tooling")].add(file_names["package.json"])
    if "pyproject.toml" in file_names or "requirements.txt" in file_names:
        ev = file_names.get("pyproject.toml") or file_names.get("requirements.txt", "")
        items[("Python Ecosystem", "Runtime & Tooling")].add(ev)
    if "cargo.toml" in file_names:
        items[("Rust / Cargo", "Runtime & Tooling")].add(file_names["cargo.toml"])
    if "dockerfile" in file_names or "docker-compose.yml" in file_names:
        ev = file_names.get("docker-compose.yml") or file_names.get("dockerfile", "")
        items[("Docker", "Infrastructure")].add(ev)
    if any(name.startswith("next.config") for name in file_names):
        items[("Next.js", "Framework")].add("next.config")
    if "tsconfig.json" in file_names:
        items[("TypeScript", "Language")].add(file_names["tsconfig.json"])

    dep_modules = {d.target_module.lower(): d.source_path for d in deps}
    framework_signals = [
        ("fastapi", "FastAPI", "Framework"),
        ("sqlalchemy", "SQLAlchemy", "ORM / Data"),
        ("pydantic", "Pydantic", "Validation"),
        ("react", "React", "Framework"),
        ("next", "Next.js", "Framework"),
        ("@xyflow/react", "React Flow", "Visualization"),
        ("zustand", "Zustand", "State Management"),
        ("@tanstack/react-query", "TanStack Query", "Data Fetching"),
        ("framer-motion", "Framer Motion", "UI Animation"),
        ("express", "Express", "Framework"),
        ("django", "Django", "Framework"),
        ("flask", "Flask", "Framework"),
        ("pytest", "Pytest", "Testing"),
        ("vitest", "Vitest", "Testing"),
    ]
    for mod_prefix, label, category in framework_signals:
        for dep_mod, src in dep_modules.items():
            if dep_mod == mod_prefix or dep_mod.startswith(f"{mod_prefix}.") or dep_mod.startswith(f"{mod_prefix}/"):
                items[(label, category)].add(src)
                break

    for c in chunks:
        content_lower = c.content.lower()
        if "fastapi" in content_lower or "apirouter" in content_lower:
            items[("FastAPI", "Framework")].add(c.file_path)
        if "sqlalchemy" in content_lower or "mapped_column" in content_lower:
            items[("SQLAlchemy", "ORM / Data")].add(c.file_path)

    result = [
        TechStackItem(
            name=name,
            category=category,
            confidence="direct",
            evidence=sorted(ev)[:5],
        )
        for (name, category), ev in sorted(items.items(), key=lambda kv: (kv[0][1], kv[0][0]))
    ]
    return result


def _detect_cycles(adjacency: Dict[str, Set[str]], max_cycles: int = 8) -> List[List[str]]:
    cycles: List[List[str]] = []
    seen_signatures: Set[Tuple[str, ...]] = set()
    visited: Set[str] = set()
    stack: List[str] = []
    on_stack: Set[str] = set()

    def dfs(node: str) -> None:
        if len(cycles) >= max_cycles:
            return
        visited.add(node)
        stack.append(node)
        on_stack.add(node)
        for nxt in sorted(adjacency.get(node, ())):
            if nxt in on_stack:
                idx = stack.index(nxt)
                cyc = stack[idx:] + [nxt]
                sig = tuple(sorted(cyc[:-1]))
                if sig not in seen_signatures:
                    seen_signatures.add(sig)
                    cycles.append(cyc)
            elif nxt not in visited:
                dfs(nxt)
        stack.pop()
        on_stack.discard(node)

    for node in sorted(adjacency.keys()):
        if node not in visited and len(cycles) < max_cycles:
            dfs(node)
    return cycles


def _extract_api_endpoints(chunks: Sequence[CodeChunk]) -> List[DiscoveredEndpoint]:
    endpoints: List[DiscoveredEndpoint] = []
    seen: Set[Tuple[str, str, str, int]] = set()

    for chunk in chunks:
        text = chunk.content
        for match in FASTAPI_ROUTE_RE.finditer(text):
            method = match.group(1).upper()
            path = match.group(2)
            tail = text[match.end() : match.end() + 200]
            fn_match = PY_DEF_RE.search(tail)
            handler = fn_match.group(1) if fn_match else chunk.symbol_name
            line_offset = text[: match.start()].count("\n")
            line_no = chunk.start_line + line_offset
            key = (method, path, chunk.file_path, line_no)
            if key not in seen:
                seen.add(key)
                endpoints.append(
                    DiscoveredEndpoint(
                        method=method,
                        path=path,
                        handler=handler,
                        file_path=chunk.file_path,
                        line_number=line_no,
                        framework="FastAPI",
                    )
                )

        for match in EXPRESS_ROUTE_RE.finditer(text):
            method = match.group(1).upper()
            path = match.group(2)
            line_no = chunk.start_line + text[: match.start()].count("\n")
            key = (method, path, chunk.file_path, line_no)
            if key not in seen:
                seen.add(key)
                endpoints.append(
                    DiscoveredEndpoint(
                        method=method,
                        path=path,
                        handler=chunk.symbol_name,
                        file_path=chunk.file_path,
                        line_number=line_no,
                        framework="Express/Router",
                    )
                )

        if chunk.file_path.endswith(("route.ts", "route.tsx", "route.js")):
            for match in NEXT_ROUTE_HANDLER_RE.finditer(text):
                method = match.group(1).upper()
                route_path = "/" + chunk.file_path.split("app/", 1)[-1].rsplit("/route.", 1)[0]
                line_no = chunk.start_line + text[: match.start()].count("\n")
                key = (method, route_path, chunk.file_path, line_no)
                if key not in seen:
                    seen.add(key)
                    endpoints.append(
                        DiscoveredEndpoint(
                            method=method,
                            path=route_path,
                            handler=method,
                            file_path=chunk.file_path,
                            line_number=line_no,
                            framework="Next.js App Router",
                        )
                    )

    return endpoints[:100]


def _extract_database_models(chunks: Sequence[CodeChunk]) -> List[DatabaseModelSummary]:
    models: List[DatabaseModelSummary] = []
    seen: Set[Tuple[str, str]] = set()

    for chunk in chunks:
        text = chunk.content
        for match in SQLALCHEMY_CLASS_RE.finditer(text):
            model_name = match.group(1)
            table_match = TABLENAME_RE.search(text[match.start() :])
            table_name = table_match.group(1) if table_match else None
            fields = MAPPED_COL_RE.findall(text[match.start() :])[:20]
            line_no = chunk.start_line + text[: match.start()].count("\n")
            if (model_name, chunk.file_path) not in seen:
                seen.add((model_name, chunk.file_path))
                models.append(
                    DatabaseModelSummary(
                        model_name=model_name,
                        table_name=table_name,
                        orm="SQLAlchemy",
                        file_path=chunk.file_path,
                        line_number=line_no,
                        fields=fields,
                    )
                )

        for match in PRISMA_MODEL_RE.finditer(text):
            model_name = match.group(1)
            if (model_name, chunk.file_path) not in seen:
                seen.add((model_name, chunk.file_path))
                models.append(
                    DatabaseModelSummary(
                        model_name=model_name,
                        table_name=model_name.lower(),
                        orm="Prisma",
                        file_path=chunk.file_path,
                        line_number=chunk.start_line + text[: match.start()].count("\n"),
                        fields=[],
                    )
                )

        for match in SQL_TABLE_RE.finditer(text):
            table_name = match.group(1)
            if (table_name, chunk.file_path) not in seen:
                seen.add((table_name, chunk.file_path))
                models.append(
                    DatabaseModelSummary(
                        model_name=table_name,
                        table_name=table_name,
                        orm="SQL DDL",
                        file_path=chunk.file_path,
                        line_number=chunk.start_line + text[: match.start()].count("\n"),
                        fields=[],
                    )
                )

    return models[:100]


def _reconstruct_execution_flows(
    entry_points: Sequence[str],
    endpoints: Sequence[DiscoveredEndpoint],
    kg_edges: Sequence[KGEdge],
) -> List[ExecutionFlowTrace]:
    adj: Dict[str, List[Tuple[str, str]]] = defaultdict(list)
    for e in kg_edges:
        if e.edge_type in {"IMPORTS", "CALLS"}:
            adj[e.source_key].append((e.target_key, e.edge_type))

    seeds: List[Tuple[str, str]] = []
    for ep in endpoints[:8]:
        seeds.append((f"file:{ep.file_path}", f"API {ep.method} {ep.path}"))
    for entry in entry_points[:6]:
        key = f"file:{entry}"
        if all(s[0] != key for s in seeds):
            seeds.append((key, "Entry Point"))

    flows: List[ExecutionFlowTrace] = []
    for start_key, flow_type in seeds[:10]:
        steps: List[str] = [start_key.removeprefix("file:")]
        visited = {start_key}
        current = start_key
        depth = 0
        for _ in range(4):
            neighbors = [t for t, _ in adj.get(current, []) if t not in visited and t.startswith(("file:", "symbol:"))]
            if not neighbors:
                break
            nxt = sorted(neighbors)[0]
            visited.add(nxt)
            steps.append(nxt.removeprefix("file:").removeprefix("symbol:"))
            current = nxt
            depth += 1
        flows.append(
            ExecutionFlowTrace(
                entry_point=start_key.removeprefix("file:"),
                flow_type=flow_type,
                steps=steps,
                depth=depth,
            )
        )
    return flows


def _build_forensic_findings(
    files: Sequence[RepositoryFile],
    chunks: Sequence[CodeChunk],
    circular_deps: Sequence[List[str]],
    in_deg: Counter[str],
    out_deg: Counter[str],
) -> List[ForensicFinding]:
    findings: List[ForensicFinding] = []
    idx = 1

    for cycle in circular_deps[:5]:
        findings.append(
            ForensicFinding(
                finding_id=f"FORENSIC-{idx:03d}",
                title="Circular Dependency Cycle Detected",
                severity="high",
                category="architecture",
                file_path=cycle[0] if cycle else None,
                description="Modules form a circular import loop that complicates refactoring and initialization.",
                evidence=" -> ".join(cycle),
            )
        )
        idx += 1

    for f in sorted(files, key=lambda x: x.line_count, reverse=True)[:5]:
        if f.line_count >= 400:
            findings.append(
                ForensicFinding(
                    finding_id=f"FORENSIC-{idx:03d}",
                    title=f"High-Volume Monolithic File ({f.line_count} lines)",
                    severity="medium",
                    category="maintainability",
                    file_path=f.file_path,
                    description="File exceeds 400 lines and may combine multiple responsibilities.",
                    evidence=f"{f.file_path} ({f.line_count} lines, {f.language})",
                )
            )
            idx += 1

    for f in files:
        fan_in = in_deg.get(f.file_path, 0)
        fan_out = out_deg.get(f.file_path, 0)
        if fan_in == 0 and fan_out == 0 and f.file_path.split("/")[-1].lower() not in ENTRY_POINT_NAMES:
            if not f.file_path.lower().endswith((".md", ".json", ".yml", ".yaml", ".txt", ".css")):
                findings.append(
                    ForensicFinding(
                        finding_id=f"FORENSIC-{idx:03d}",
                        title="Isolated / Unreferenced Source File",
                        severity="low",
                        category="dead_code_candidate",
                        file_path=f.file_path,
                        description="No incoming or outgoing Knowledge Graph import edges were detected.",
                        evidence=f"in_degree=0, out_degree=0 ({f.language})",
                    )
                )
                idx += 1
                if idx > 20:
                    break

    chunk_counts = Counter(c.file_path for c in chunks)
    for fpath, cnt in chunk_counts.most_common(3):
        if cnt >= 15:
            findings.append(
                ForensicFinding(
                    finding_id=f"FORENSIC-{idx:03d}",
                    title=f"High Symbol Density ({cnt} symbols)",
                    severity="low",
                    category="complexity",
                    file_path=fpath,
                    description="File defines a large number of extracted AST symbols and may benefit from modularization.",
                    evidence=f"{cnt} AST chunks in {fpath}",
                )
            )
            idx += 1

    return findings


def _render_markdown_report(
    repo_name: str,
    scan_mode: str,
    summary: str,
    tech_stack: Sequence[TechStackItem],
    arch: ArchitectureReconstruction,
    endpoints: Sequence[DiscoveredEndpoint],
    db_models: Sequence[DatabaseModelSummary],
    flows: Sequence[ExecutionFlowTrace],
    findings: Sequence[ForensicFinding],
) -> str:
    lines = [
        f"# CODEATLAS Reverse Engineering Dossier — {repo_name}",
        "",
        f"**Scan Mode:** `{scan_mode}`",
        "",
        "## Executive Summary",
        summary,
        "",
        "## Architecture Reconstruction",
        f"- Indexed Files: {arch.total_files}",
        f"- Extracted Symbols: {arch.total_symbols}",
        f"- Knowledge Graph Nodes: {arch.total_kg_nodes}",
        f"- Knowledge Graph Edges: {arch.total_kg_edges}",
        f"- Entry Points: {', '.join(arch.entry_points) if arch.entry_points else 'None detected'}",
        f"- Hub Files: {', '.join(arch.hub_files) if arch.hub_files else 'None detected'}",
        "",
        "## Technology Stack",
    ]
    for t in tech_stack:
        lines.append(f"- **{t.name}** ({t.category}) — evidence: {', '.join(t.evidence)}")

    if endpoints:
        lines.extend(["", "## Discovered API Endpoints"])
        for ep in endpoints:
            lines.append(
                f"- `{ep.method} {ep.path}` -> `{ep.handler}` ({ep.file_path}:{ep.line_number}, {ep.framework})"
            )

    if db_models:
        lines.extend(["", "## Database Schema Models"])
        for m in db_models:
            tbl = f" table `{m.table_name}`" if m.table_name else ""
            lines.append(f"- **{m.model_name}** ({m.orm}{tbl}) — {m.file_path}:{m.line_number}")

    if flows:
        lines.extend(["", "## Reconstructed Execution Flows"])
        for fl in flows:
            lines.append(f"- **{fl.flow_type}** (`{fl.entry_point}`): {' -> '.join(fl.steps)}")

    if findings:
        lines.extend(["", "## Forensic Findings"])
        for fd in findings:
            lines.append(f"- [{fd.severity.upper()}] **{fd.title}**: {fd.description} (`{fd.evidence}`)")

    return "\n".join(lines)


def _to_response(row: ReverseEngineeringReport) -> ReverseEngineeringReportResponse:
    return ReverseEngineeringReportResponse(
        id=row.id,
        repository_id=row.repository_id,
        scan_mode=row.scan_mode,
        status=row.status,
        summary=row.summary,
        tech_stack=[TechStackItem(**item) for item in json.loads(row.tech_stack_json or "[]")],
        architecture=ArchitectureReconstruction(**json.loads(row.architecture_json or "{}")),
        api_endpoints=[DiscoveredEndpoint(**ep) for ep in json.loads(row.api_endpoints_json or "[]")],
        database_models=[DatabaseModelSummary(**m) for m in json.loads(row.database_models_json or "[]")],
        execution_flows=[ExecutionFlowTrace(**fl) for fl in json.loads(row.execution_flows_json or "[]")],
        forensic_findings=[ForensicFinding(**fd) for fd in json.loads(row.forensic_findings_json or "[]")],
        markdown_report=row.markdown_report,
        created_at=row.created_at,
    )


async def run_reverse_engineering_scan(
    db: AsyncSession,
    repo: Repository,
    scan_mode: ScanMode = "quick_scan",
    focus_path: Optional[str] = None,
) -> ReverseEngineeringReportResponse:
    """Execute Quick Scan, Deep Analysis, or Forensic Analysis on an indexed repository."""
    files = list(
        (
            await db.execute(
                select(RepositoryFile).where(RepositoryFile.repository_id == repo.id)
            )
        )
        .scalars()
        .all()
    )
    if focus_path:
        files = [f for f in files if focus_path in f.file_path]

    if not files:
        report = ReverseEngineeringReport(
            repository_id=repo.id,
            scan_mode=scan_mode,
            status="needs_indexing",
            summary="No indexed files found for this repository. Run repository indexing before Reverse Engineering.",
            markdown_report=f"# {repo.full_name}\n\nRepository has not been indexed yet.",
        )
        db.add(report)
        await db.commit()
        await db.refresh(report)
        return _to_response(report)

    chunks = list(
        (
            await db.execute(
                select(CodeChunk).where(CodeChunk.repository_id == repo.id)
            )
        )
        .scalars()
        .all()
    )
    deps = list(
        (
            await db.execute(
                select(FileDependency).where(FileDependency.repository_id == repo.id)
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

    tech_stack = _fingerprint_tech_stack(files, chunks, deps)

    layer_files: Dict[str, List[str]] = defaultdict(list)
    entry_points: List[str] = []
    for f in files:
        layer_files[_classify_layer(f.file_path)].append(f.file_path)
        if f.file_path.split("/")[-1].lower() in ENTRY_POINT_NAMES:
            entry_points.append(f.file_path)

    adjacency: Dict[str, Set[str]] = defaultdict(set)
    in_deg: Counter[str] = Counter()
    out_deg: Counter[str] = Counter()
    for d in deps:
        if d.is_internal and d.resolved_path:
            adjacency[d.source_path].add(d.resolved_path)
            out_deg[d.source_path] += 1
            in_deg[d.resolved_path] += 1
    for e in kg_edges:
        if e.edge_type == "IMPORTS" and e.source_key.startswith("file:") and e.target_key.startswith("file:"):
            src = e.source_key.removeprefix("file:")
            tgt = e.target_key.removeprefix("file:")
            if tgt not in adjacency[src]:
                adjacency[src].add(tgt)
                out_deg[src] += 1
                in_deg[tgt] += 1

    degree_total = Counter({f.file_path: in_deg[f.file_path] + out_deg[f.file_path] for f in files})
    hub_files = [fp for fp, deg in degree_total.most_common(6) if deg > 0]
    circular_deps = _detect_cycles(adjacency)

    arch = ArchitectureReconstruction(
        total_files=len(files),
        total_symbols=len(chunks),
        total_kg_nodes=len(kg_nodes),
        total_kg_edges=len(kg_edges),
        entry_points=sorted(entry_points)[:15],
        hub_files=hub_files,
        circular_dependencies=circular_deps,
        layers=[
            ArchitectureLayerSummary(
                layer=layer,
                file_count=len(paths),
                sample_files=sorted(paths)[:5],
            )
            for layer, paths in sorted(layer_files.items(), key=lambda kv: -len(kv[1]))
        ],
    )

    endpoints: List[DiscoveredEndpoint] = []
    db_models: List[DatabaseModelSummary] = []
    flows: List[ExecutionFlowTrace] = []
    findings: List[ForensicFinding] = []

    if scan_mode in ("deep_analysis", "forensic_analysis"):
        endpoints = _extract_api_endpoints(chunks)
        db_models = _extract_database_models(chunks)

    if scan_mode == "forensic_analysis":
        flows = _reconstruct_execution_flows(entry_points, endpoints, kg_edges)
        findings = _build_forensic_findings(files, chunks, circular_deps, in_deg, out_deg)

    summary = (
        f"{scan_mode.replace('_', ' ').title()} completed for {repo.full_name}: "
        f"{len(files)} file(s), {len(chunks)} AST symbol(s), {len(tech_stack)} technology signal(s), "
        f"{len(endpoints)} API endpoint(s), {len(db_models)} data model(s), "
        f"{len(flows)} execution flow(s), and {len(findings)} forensic finding(s)."
    )

    markdown = _render_markdown_report(
        repo_name=repo.full_name,
        scan_mode=scan_mode,
        summary=summary,
        tech_stack=tech_stack,
        arch=arch,
        endpoints=endpoints,
        db_models=db_models,
        flows=flows,
        findings=findings,
    )

    row = ReverseEngineeringReport(
        repository_id=repo.id,
        scan_mode=scan_mode,
        status="completed",
        summary=summary,
        tech_stack_json=json.dumps([t.model_dump() for t in tech_stack]),
        architecture_json=json.dumps(arch.model_dump()),
        api_endpoints_json=json.dumps([ep.model_dump() for ep in endpoints]),
        database_models_json=json.dumps([m.model_dump() for m in db_models]),
        execution_flows_json=json.dumps([fl.model_dump() for fl in flows]),
        forensic_findings_json=json.dumps([fd.model_dump() for fd in findings]),
        markdown_report=markdown,
    )
    db.add(row)
    await db.commit()
    await db.refresh(row)
    return _to_response(row)


async def list_reverse_engineering_reports(
    db: AsyncSession, repo_id: int
) -> List[ReverseEngineeringReportResponse]:
    rows = (
        (
            await db.execute(
                select(ReverseEngineeringReport)
                .where(ReverseEngineeringReport.repository_id == repo_id)
                .order_by(ReverseEngineeringReport.created_at.desc(), ReverseEngineeringReport.id.desc())
            )
        )
        .scalars()
        .all()
    )
    return [_to_response(r) for r in rows]


async def get_reverse_engineering_report(
    db: AsyncSession, repo_id: int, report_id: int
) -> Optional[ReverseEngineeringReportResponse]:
    row = (
        await db.execute(
            select(ReverseEngineeringReport).where(
                ReverseEngineeringReport.repository_id == repo_id,
                ReverseEngineeringReport.id == report_id,
            )
        )
    ).scalar_one_or_none()
    return _to_response(row) if row else None
