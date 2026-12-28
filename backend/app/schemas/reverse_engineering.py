"""Pydantic schemas for Phase 04 Reverse Engineering Studio."""

from datetime import datetime
from typing import List, Literal, Optional
from pydantic import BaseModel, Field

ScanMode = Literal["quick_scan", "deep_analysis", "forensic_analysis"]


class ReverseEngineeringScanRequest(BaseModel):
    scan_mode: ScanMode = "quick_scan"
    focus_path: Optional[str] = Field(default=None, max_length=500)


class TechStackItem(BaseModel):
    name: str
    category: str
    confidence: str
    evidence: List[str] = []


class ArchitectureLayerSummary(BaseModel):
    layer: str
    file_count: int
    sample_files: List[str] = []


class ArchitectureReconstruction(BaseModel):
    total_files: int = 0
    total_symbols: int = 0
    total_kg_nodes: int = 0
    total_kg_edges: int = 0
    entry_points: List[str] = []
    hub_files: List[str] = []
    circular_dependencies: List[List[str]] = []
    layers: List[ArchitectureLayerSummary] = []


class DiscoveredEndpoint(BaseModel):
    method: str
    path: str
    handler: str
    file_path: str
    line_number: int
    framework: str


class DatabaseModelSummary(BaseModel):
    model_name: str
    table_name: Optional[str] = None
    orm: str
    file_path: str
    line_number: int
    fields: List[str] = []


class ExecutionFlowTrace(BaseModel):
    entry_point: str
    flow_type: str
    steps: List[str] = []
    depth: int = 0


class ForensicFinding(BaseModel):
    finding_id: str
    title: str
    severity: Literal["low", "medium", "high", "critical"]
    category: str
    file_path: Optional[str] = None
    description: str
    evidence: str


class ReverseEngineeringReportResponse(BaseModel):
    id: int
    repository_id: int
    scan_mode: str
    status: str
    summary: str
    tech_stack: List[TechStackItem] = []
    architecture: ArchitectureReconstruction = ArchitectureReconstruction()
    api_endpoints: List[DiscoveredEndpoint] = []
    database_models: List[DatabaseModelSummary] = []
    execution_flows: List[ExecutionFlowTrace] = []
    forensic_findings: List[ForensicFinding] = []
    markdown_report: str = ""
    created_at: datetime
