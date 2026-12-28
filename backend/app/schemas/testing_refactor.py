"""Pydantic schemas for Phase 09 Automated Testing and Refactoring."""

from typing import List, Optional
from pydantic import BaseModel, Field


class TestGapItem(BaseModel):
    file_path: str
    language: str
    symbol_count: int
    kg_degree: int
    suggested_test_path: str
    reason: str


class TestGapOverviewResponse(BaseModel):
    repository_id: int
    status: str
    source_files_count: int = 0
    test_files_count: int = 0
    untested_candidates: List[TestGapItem] = []


class GenerateTestRequest(BaseModel):
    file_path: str = Field(..., min_length=1, max_length=500)


class GeneratedTestResponse(BaseModel):
    repository_id: int
    source_file: str
    suggested_test_path: str
    framework: str
    covered_symbols: List[str] = []
    test_code: str


class RefactoringOpportunity(BaseModel):
    opportunity_id: str
    title: str
    category: str
    severity: str
    file_path: str
    rationale: str
    impacted_dependents: List[str] = []
    safe_steps: List[str] = []


class RefactoringPlanResponse(BaseModel):
    repository_id: int
    status: str
    opportunities: List[RefactoringOpportunity] = []
