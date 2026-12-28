"""Pydantic schemas for the Repository Knowledge Graph."""

from typing import Dict, List, Optional
from pydantic import BaseModel


class KGNodeOut(BaseModel):
    """Knowledge graph node."""

    id: int
    node_key: str
    node_type: str
    name: str
    file_path: Optional[str] = None
    language: Optional[str] = None
    start_line: Optional[int] = None
    end_line: Optional[int] = None


class KGEdgeOut(BaseModel):
    """Knowledge graph directed edge."""

    id: int
    source_key: str
    target_key: str
    edge_type: str
    confidence: str
    line_number: Optional[int] = None


class KnowledgeGraphResponse(BaseModel):
    """Repository Knowledge Graph payload with summary counts."""

    repository_id: int
    node_counts: Dict[str, int]
    edge_counts: Dict[str, int]
    nodes: List[KGNodeOut]
    edges: List[KGEdgeOut]


class KGNeighborsResponse(BaseModel):
    """Incoming and outgoing relationships for a single Knowledge Graph node."""

    repository_id: int
    node: KGNodeOut
    incoming: List[KGEdgeOut]
    outgoing: List[KGEdgeOut]
