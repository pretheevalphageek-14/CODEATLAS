"""Pydantic schemas for Phase 05 Behavioral and Execution Intelligence."""

from typing import List, Literal, Optional
from pydantic import BaseModel, Field


class BehavioralHotspot(BaseModel):
    file_path: str
    symbol_name: str
    symbol_type: str
    start_line: int
    end_line: int
    branch_score: int
    is_async: bool
    side_effects: List[str] = []


class BehavioralFlowSummary(BaseModel):
    root_key: str
    root_label: str
    flow_kind: str
    hop_count: int
    steps: List[str] = []
    contains_async: bool = False
    side_effects: List[str] = []


class BehavioralOverviewResponse(BaseModel):
    repository_id: int
    status: str
    summary: str
    total_symbols_analyzed: int = 0
    async_symbol_count: int = 0
    side_effect_symbol_count: int = 0
    entry_flows: List[BehavioralFlowSummary] = []
    complexity_hotspots: List[BehavioralHotspot] = []
    traceable_targets: List[str] = []


class BehavioralTraceRequest(BaseModel):
    target_key: str = Field(..., min_length=1, max_length=500)
    direction: Literal["downstream", "upstream"] = "downstream"
    max_depth: int = Field(default=4, ge=1, le=6)


class BehavioralTraceHop(BaseModel):
    depth: int
    source_key: str
    target_key: str
    edge_type: str


class BehavioralTraceResponse(BaseModel):
    repository_id: int
    target_key: str
    direction: str
    visited_nodes: List[str] = []
    hops: List[BehavioralTraceHop] = []
    reached_side_effects: List[str] = []
