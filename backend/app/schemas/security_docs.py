"""Pydantic schemas for Security Intelligence, Documentation Generator, and Analytics."""

from datetime import datetime
from typing import Dict, List, Literal, Optional
from pydantic import BaseModel, Field


class SecurityFindingOut(BaseModel):
    """Security vulnerability or secret finding."""

    id: int
    repository_id: int
    file_path: str
    line_number: int
    category: str
    title: str
    description: str
    severity: str
    evidence: str
    remediation: str
    verification_status: str
    created_at: datetime


class AttackSurfaceExposure(BaseModel):
    """Knowledge Graph upstream exposure for a file with security findings."""

    vulnerable_file: str
    finding_count: int
    highest_severity: str
    upstream_callers: List[str] = []


class SecurityCenterOverviewOut(BaseModel):
    """Aggregated Security Intelligence Center telemetry."""

    repository_id: int
    total_findings: int
    external_dependency_count: int
    severity_counts: Dict[str, int] = {}
    category_counts: Dict[str, int] = {}
    attack_surface: List[AttackSurfaceExposure] = []


class GenerateDocumentationRequest(BaseModel):
    """Request to generate repository documentation in Markdown."""

    doc_type: Literal["readme", "architecture", "api", "module", "onboarding"] = "readme"


class GeneratedDocumentOut(BaseModel):
    """Generated Markdown documentation artifact."""

    id: int
    repository_id: int
    doc_type: str
    title: str
    content_markdown: str
    created_at: datetime


class RepositoryAnalyticsOut(BaseModel):
    """Transparent repository health, complexity, and debt metrics."""

    repository_id: int
    health_score: Optional[int] = None
    health_formula: str
    indexed_files: int
    total_lines: int
    total_chunks: int
    avg_lines_per_symbol: float
    bug_counts_by_severity: Dict[str, int]
    security_counts_by_severity: Dict[str, int]
    circular_dependencies_count: int
    language_distribution: Dict[str, int]


class GlobalAnalyticsOverview(BaseModel):
    """Aggregated analytics across all accessible repositories."""

    total_repositories: int
    total_indexed_files: int
    total_detected_issues: int
    average_health_score: Optional[int] = None


class CouplingHotspotOut(BaseModel):
    """Knowledge Graph coupling metrics for a file."""

    file_path: str
    fan_in: int
    fan_out: int
    total_coupling: int


class RepositoryCouplingAnalyticsOut(BaseModel):
    """Knowledge Graph coupling and technical debt indicators."""

    repository_id: int
    total_kg_nodes: int
    total_kg_edges: int
    average_coupling: float
    top_coupled_files: List[CouplingHotspotOut] = []
    technical_debt_indicators: List[str] = []
