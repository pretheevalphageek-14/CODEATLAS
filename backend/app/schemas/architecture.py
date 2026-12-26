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
