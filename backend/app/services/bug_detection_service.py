"""Deterministic static bug detection engine over indexed code chunks."""

import ast
import hashlib
from collections import defaultdict
from typing import Dict, List

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.analysis import AnalysisFinding
from app.models.intelligence import CodeChunk


def _scan_python_chunk(chunk: CodeChunk) -> List[AnalysisFinding]:
    findings: List[AnalysisFinding] = []
    lines = chunk.content.splitlines()

    # Long function check
    if chunk.symbol_type in {"function", "method"} and (
        chunk.end_line - chunk.start_line + 1
    ) > 80:
        findings.append(
            AnalysisFinding(
                repository_id=chunk.repository_id,
                file_path=chunk.file_path,
                line_number=chunk.start_line,
                title=f"Overly long {chunk.symbol_type}: {chunk.symbol_name}",
                description=(
                    f"Symbol spans {chunk.end_line - chunk.start_line + 1} lines, "
                    "increasing cyclomatic complexity and maintenance risk."
                ),
                severity="low",
                evidence=f"{chunk.file_path}:{chunk.start_line}-{chunk.end_line}",
                suggested_correction="Refactor into smaller, single-purpose helper functions.",
                verification_status="static_verified",
                rule_id="PY-LONG-FN",
            )
        )

    try:
        tree = ast.parse(chunk.content)
        for node in ast.walk(tree):
            if isinstance(node, ast.ExceptHandler) and node.type is None:
                line = chunk.start_line + getattr(node, "lineno", 1) - 1
                findings.append(
                    AnalysisFinding(
                        repository_id=chunk.repository_id,
                        file_path=chunk.file_path,
                        line_number=line,
                        title="Bare except clause",
                        description="Catching all exceptions with bare `except:` masks KeyboardInterrupt and SystemExit.",
                        severity="medium",
                        evidence=lines[node.lineno - 1].strip()
                        if node.lineno <= len(lines)
                        else "except:",
                        suggested_correction="Catch specific exception classes such as `except Exception as exc:`.",
                        verification_status="static_verified",
                        rule_id="PY-BARE-EXCEPT",
                    )
                )
            elif isinstance(node, ast.FunctionDef):
                for default in node.args.defaults:
                    if isinstance(default, (ast.List, ast.Dict, ast.Set)):
                        line = chunk.start_line + getattr(node, "lineno", 1) - 1
                        findings.append(
                            AnalysisFinding(
                                repository_id=chunk.repository_id,
                                file_path=chunk.file_path,
                                line_number=line,
                                title=f"Mutable default argument in `{node.name}`",
                                description="Mutable default arguments are shared across calls and cause subtle state bugs.",
                                severity="high",
                                evidence=f"def {node.name}(...)",
                                suggested_correction="Use `None` as default and initialize inside the function body.",
                                verification_status="static_verified",
                                rule_id="PY-MUTABLE-DEFAULT",
                            )
                        )
    except SyntaxError:
        pass

    return findings


def _scan_generic_chunk(chunk: CodeChunk) -> List[AnalysisFinding]:
    findings: List[AnalysisFinding] = []
    for idx, line in enumerate(chunk.content.splitlines(), start=chunk.start_line):
        stripped = line.strip()
        if "eval(" in stripped:
            findings.append(
                AnalysisFinding(
                    repository_id=chunk.repository_id,
                    file_path=chunk.file_path,
                    line_number=idx,
                    title="Dynamic `eval()` invocation",
                    description="Evaluating dynamic strings risks runtime errors and code injection.",
                    severity="high",
                    evidence=stripped[:180],
                    suggested_correction="Replace `eval()` with structured parsing (`json.loads` / explicit dispatch).",
                    verification_status="static_verified",
                    rule_id="GEN-EVAL",
                )
            )
    return findings


async def run_bug_scan(
    db: AsyncSession, repository_id: int
) -> List[AnalysisFinding]:
    """Run deterministic static bug detection over indexed chunks."""
    chunks = (
        await db.execute(
            select(CodeChunk).where(CodeChunk.repository_id == repository_id)
        )
    ).scalars().all()

    await db.execute(
        delete(AnalysisFinding).where(AnalysisFinding.repository_id == repository_id)
    )

    findings: List[AnalysisFinding] = []
    hash_map: Dict[str, List[CodeChunk]] = defaultdict(list)

    for chunk in chunks:
        if chunk.language == "Python":
            findings.extend(_scan_python_chunk(chunk))
        findings.extend(_scan_generic_chunk(chunk))

        normalized = "".join(chunk.content.split())
        if len(normalized) >= 120:
            digest = hashlib.sha256(normalized.encode("utf-8")).hexdigest()
            hash_map[digest].append(chunk)

    # Duplicate code detection
    for dup_chunks in hash_map.values():
        if len(dup_chunks) > 1:
            first, second = dup_chunks[0], dup_chunks[1]
            findings.append(
                AnalysisFinding(
                    repository_id=repository_id,
                    file_path=second.file_path,
                    line_number=second.start_line,
                    title=f"Duplicate code block matching `{first.symbol_name}`",
                    description=f"Identical logic also exists in `{first.file_path}:{first.start_line}`.",
                    severity="low",
                    evidence=f"{second.file_path}:{second.start_line} == {first.file_path}:{first.start_line}",
                    suggested_correction="Extract shared logic into a reusable helper function.",
                    verification_status="static_verified",
                    rule_id="DUP-BLOCK",
                )
            )

    for f in findings:
        db.add(f)
    await db.commit()
    for f in findings:
        await db.refresh(f)
    return findings
