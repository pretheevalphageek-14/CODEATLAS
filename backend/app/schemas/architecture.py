"""Pydantic schemas for Architecture Mapper dependency graphs."""

from typing import List, Literal
from pydantic import BaseModel


class ArchitectureNode(BaseModel):
    """File/module node in the repository architecture graph."""

    id: str
    label: str
    module: str
    language: str
    line_count: int
    symbol_count: int


class ArchitectureEdge(BaseModel):
    """Directed dependency edge between two nodes."""

    id: str
    source: str
    target: str
    relationship: Literal["direct", "inferred"]
    label: str


class CircularDependency(BaseModel):
    """Detected import cycle across repository files."""

    cycle: List[str]


class ArchitectureGraphResponse(BaseModel):
    """Complete architecture graph and cycle analysis for a repository."""

    repository_id: int
    nodes: List[ArchitectureNode]
    edges: List[ArchitectureEdge]
    circular_dependencies: List[CircularDependency]
    modules: List[str]


class MultiLevelNode(BaseModel):
    """Generic node for Module, File, Call Graph, or Inheritance architecture views."""

    id: str
    label: str
    group: str
    kind: str
    file_path: str | None = None
    start_line: int | None = None


class MultiLevelEdge(BaseModel):
    """Directed edge for multi-level architecture visualization."""

    id: str
    source: str
    target: str
    edge_type: str
    confidence: str
    weight: int = 1


class MultiLevelArchitectureResponse(BaseModel):
    """Multi-level architecture graph derived from the shared Knowledge Graph."""

    repository_id: int
    level: Literal["module", "file", "call_graph", "inheritance"]
    nodes: List[MultiLevelNode]
    edges: List[MultiLevelEdge]
