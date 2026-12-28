"""Tree-sitter AST parsing, semantic code chunking, and dependency extraction."""

from dataclasses import dataclass
from typing import Dict, List, Optional, Tuple

import tree_sitter
import tree_sitter_javascript
import tree_sitter_python
import tree_sitter_typescript


@dataclass
class ParsedChunk:
    """Logical code chunk extracted from AST or structured fallback."""

    symbol_name: str
    symbol_type: str
    start_line: int
    end_line: int
    content: str


@dataclass
class ParsedDependency:
    """Import or module dependency extracted from source code."""

    target_module: str
    dependency_type: str
    is_internal: bool


@dataclass
class ParsedCall:
    """Function/method call site extracted from AST."""

    caller_symbol: str
    callee_name: str
    line_number: int


@dataclass
class ParsedInheritance:
    """Class inheritance relationship extracted from AST."""

    class_name: str
    base_name: str
    line_number: int


@dataclass
class ParseResult:
    """Combined AST parsing output for a single file."""

    line_count: int
    chunks: List[ParsedChunk]
    dependencies: List[ParsedDependency]
    calls: List[ParsedCall]
    inheritances: List[ParsedInheritance]


_LANGUAGES: Dict[str, tree_sitter.Language] = {
    "Python": tree_sitter.Language(tree_sitter_python.language()),
    "JavaScript": tree_sitter.Language(tree_sitter_javascript.language()),
    "JSX": tree_sitter.Language(tree_sitter_javascript.language()),
    "TypeScript": tree_sitter.Language(tree_sitter_typescript.language_typescript()),
    "TSX": tree_sitter.Language(tree_sitter_typescript.language_tsx()),
}


def _node_text(node: tree_sitter.Node, source_bytes: bytes) -> str:
    return source_bytes[node.start_byte : node.end_byte].decode("utf-8", errors="replace")


def _extract_identifier(node: tree_sitter.Node, source_bytes: bytes) -> Optional[str]:
    for child in node.children:
        if child.type in {"identifier", "type_identifier", "property_identifier"}:
            return _node_text(child, source_bytes)
    return None


def _parse_python(
    root: tree_sitter.Node, source_bytes: bytes, lines: List[str]
) -> Tuple[List[ParsedChunk], List[ParsedDependency]]:
    chunks: List[ParsedChunk] = []
    deps: List[ParsedDependency] = []

    for child in root.children:
        node = child
        if child.type == "decorated_definition":
            inner = next(
                (
                    c
                    for c in child.children
                    if c.type in {"function_definition", "class_definition"}
                ),
                None,
            )
            if inner is not None:
                node = inner

        if node.type == "function_definition":
            name = _extract_identifier(node, source_bytes) or "anonymous_function"
            start_line = child.start_point.row + 1
            end_line = child.end_point.row + 1
            chunks.append(
                ParsedChunk(
                    symbol_name=name,
                    symbol_type="function",
                    start_line=start_line,
                    end_line=end_line,
                    content="\n".join(lines[start_line - 1 : end_line]),
                )
            )
        elif node.type == "class_definition":
            name = _extract_identifier(node, source_bytes) or "AnonymousClass"
            start_line = child.start_point.row + 1
            end_line = child.end_point.row + 1
            chunks.append(
                ParsedChunk(
                    symbol_name=name,
                    symbol_type="class",
                    start_line=start_line,
                    end_line=end_line,
                    content="\n".join(lines[start_line - 1 : end_line]),
                )
            )
            # Also extract methods inside the class body
            body = node.child_by_field_name("body")
            if body is not None:
                for member in body.children:
                    m_node = member
                    if member.type == "decorated_definition":
                        m_inner = next(
                            (
                                c
                                for c in member.children
                                if c.type == "function_definition"
                            ),
                            None,
                        )
                        if m_inner is not None:
                            m_node = m_inner
                    if m_node.type == "function_definition":
                        m_name = _extract_identifier(m_node, source_bytes) or "method"
                        m_start = member.start_point.row + 1
                        m_end = member.end_point.row + 1
                        chunks.append(
                            ParsedChunk(
                                symbol_name=f"{name}.{m_name}",
                                symbol_type="method",
                                start_line=m_start,
                                end_line=m_end,
                                content="\n".join(lines[m_start - 1 : m_end]),
                            )
                        )
        elif child.type == "import_statement":
            raw = _node_text(child, source_bytes).replace("import ", "").strip()
            for part in raw.split(","):
                target = part.strip().split(" as ")[0].strip()
                if target:
                    deps.append(
                        ParsedDependency(
                            target_module=target,
                            dependency_type="import",
                            is_internal=target.startswith("app") or target.startswith("."),
                        )
                    )
        elif child.type == "import_from_statement":
            module_node = child.child_by_field_name("module_name")
            if module_node is not None:
                target = _node_text(module_node, source_bytes).strip()
                deps.append(
                    ParsedDependency(
                        target_module=target,
                        dependency_type="from_import",
                        is_internal=target.startswith("app") or target.startswith("."),
                    )
                )

    return chunks, deps


def _parse_js_ts(
    root: tree_sitter.Node, source_bytes: bytes, lines: List[str]
) -> Tuple[List[ParsedChunk], List[ParsedDependency]]:
    chunks: List[ParsedChunk] = []
    deps: List[ParsedDependency] = []

    for child in root.children:
        node = child
        if child.type == "export_statement":
            decl = child.child_by_field_name("declaration")
            if decl is not None:
                node = decl

        if node.type in {"function_declaration", "generator_function_declaration"}:
            name = _extract_identifier(node, source_bytes) or "anonymous_function"
            start_line = child.start_point.row + 1
            end_line = child.end_point.row + 1
            chunks.append(
                ParsedChunk(
                    symbol_name=name,
                    symbol_type="function",
                    start_line=start_line,
                    end_line=end_line,
                    content="\n".join(lines[start_line - 1 : end_line]),
                )
            )
        elif node.type == "class_declaration":
            name = _extract_identifier(node, source_bytes) or "AnonymousClass"
            start_line = child.start_point.row + 1
            end_line = child.end_point.row + 1
            chunks.append(
                ParsedChunk(
                    symbol_name=name,
                    symbol_type="class",
                    start_line=start_line,
                    end_line=end_line,
                    content="\n".join(lines[start_line - 1 : end_line]),
                )
            )
        elif node.type in {"lexical_declaration", "variable_declaration"}:
            # Capture top-level arrow functions / React components / constants >= 3 lines
            start_line = child.start_point.row + 1
            end_line = child.end_point.row + 1
            if end_line - start_line >= 2:
                declarator = next(
                    (c for c in node.children if c.type == "variable_declarator"), None
                )
                name = (
                    _extract_identifier(declarator, source_bytes)
                    if declarator
                    else None
                ) or "declaration"
                chunks.append(
                    ParsedChunk(
                        symbol_name=name,
                        symbol_type="function",
                        start_line=start_line,
                        end_line=end_line,
                        content="\n".join(lines[start_line - 1 : end_line]),
                    )
                )
        elif node.type in {"interface_declaration", "type_alias_declaration"}:
            name = _extract_identifier(node, source_bytes) or "Type"
            start_line = child.start_point.row + 1
            end_line = child.end_point.row + 1
            chunks.append(
                ParsedChunk(
                    symbol_name=name,
                    symbol_type="type",
                    start_line=start_line,
                    end_line=end_line,
                    content="\n".join(lines[start_line - 1 : end_line]),
                )
            )
        elif child.type == "import_statement":
            source_node = child.child_by_field_name("source")
            if source_node is not None:
                target = _node_text(source_node, source_bytes).strip("'\"")
                deps.append(
                    ParsedDependency(
                        target_module=target,
                        dependency_type="import",
                        is_internal=target.startswith(".") or target.startswith("@/"),
                    )
                )

    return chunks, deps


def _fallback_chunks(file_path: str, lines: List[str], window: int = 80) -> List[ParsedChunk]:
    """Create line-bounded module chunks for non-AST languages or top-level-only files."""
    if not lines:
        return []
    chunks: List[ParsedChunk] = []
    total = len(lines)
    for start_idx in range(0, total, window):
        end_idx = min(start_idx + window, total)
        part_num = (start_idx // window) + 1
        symbol = file_path if total <= window else f"{file_path}#part-{part_num}"
        chunks.append(
            ParsedChunk(
                symbol_name=symbol,
                symbol_type="module",
                start_line=start_idx + 1,
                end_line=end_idx,
                content="\n".join(lines[start_idx:end_idx]),
            )
        )
    return chunks


def _collect_calls_in_subtree(
    node: tree_sitter.Node,
    source_bytes: bytes,
    caller_symbol: str,
    call_node_types: set[str],
    out: List[ParsedCall],
) -> None:
    if node.type in call_node_types:
        fn_node = node.child_by_field_name("function")
        if fn_node is not None:
            raw = _node_text(fn_node, source_bytes).strip()
            callee = raw.split(".")[-1].split("(")[0].strip()
            if callee and callee.isidentifier():
                out.append(
                    ParsedCall(
                        caller_symbol=caller_symbol,
                        callee_name=callee,
                        line_number=node.start_point.row + 1,
                    )
                )
    for child in node.children:
        _collect_calls_in_subtree(child, source_bytes, caller_symbol, call_node_types, out)


def parse_source_code(file_path: str, language: str, content: str) -> ParseResult:
    """Parse source code with Tree-sitter when supported, falling back cleanly."""
    lines = content.splitlines()
    line_count = len(lines)
    chunks: List[ParsedChunk] = []
    deps: List[ParsedDependency] = []
    calls: List[ParsedCall] = []
    inheritances: List[ParsedInheritance] = []

    ts_lang = _LANGUAGES.get(language)
    if ts_lang is not None and content.strip():
        source_bytes = content.encode("utf-8", errors="replace")
        parser = tree_sitter.Parser(ts_lang)
        tree = parser.parse(source_bytes)
        if language == "Python":
            chunks, deps = _parse_python(tree.root_node, source_bytes, lines)
            for c in chunks:
                if c.symbol_type in {"function", "method"}:
                    sub_tree = parser.parse(c.content.encode("utf-8", errors="replace"))
                    _collect_calls_in_subtree(
                        sub_tree.root_node,
                        c.content.encode("utf-8", errors="replace"),
                        c.symbol_name,
                        {"call"},
                        calls,
                    )
            for child in tree.root_node.children:
                if child.type == "class_definition":
                    cls_name = _extract_identifier(child, source_bytes) or "AnonymousClass"
                    supers = child.child_by_field_name("superclasses")
                    if supers is not None:
                        for arg in supers.children:
                            if arg.type in {"identifier", "attribute"}:
                                base = _node_text(arg, source_bytes).split(".")[-1].strip()
                                if base:
                                    inheritances.append(
                                        ParsedInheritance(
                                            class_name=cls_name,
                                            base_name=base,
                                            line_number=child.start_point.row + 1,
                                        )
                                    )
        else:
            chunks, deps = _parse_js_ts(tree.root_node, source_bytes, lines)
            for c in chunks:
                if c.symbol_type in {"function", "method"}:
                    sub_tree = parser.parse(c.content.encode("utf-8", errors="replace"))
                    _collect_calls_in_subtree(
                        sub_tree.root_node,
                        c.content.encode("utf-8", errors="replace"),
                        c.symbol_name,
                        {"call_expression"},
                        calls,
                    )

    if not chunks and content.strip():
        chunks = _fallback_chunks(file_path, lines)

    return ParseResult(
        line_count=line_count,
        chunks=chunks,
        dependencies=deps,
        calls=calls,
        inheritances=inheritances,
    )
