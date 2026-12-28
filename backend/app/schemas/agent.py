"""Pydantic schemas for Phase 07 Autonomous AI Agent System."""

from datetime import datetime
from typing import List, Literal
from pydantic import BaseModel, Field

AgentRole = Literal[
    "architecture_analyst",
    "bug_hunter",
    "refactor_planner",
    "security_auditor",
    "documentation_specialist",
    "performance_specialist",
    "testing_specialist",
]


class AgentRunRequest(BaseModel):
    agent_role: AgentRole = "architecture_analyst"
    goal: str = Field(..., min_length=3, max_length=2000)
    max_steps: int = Field(default=4, ge=1, le=6)


class AgentToolStep(BaseModel):
    step_index: int
    tool_name: str
    tool_input: str
    observation: str


class SandboxedPatchProposal(BaseModel):
    file_path: str
    rationale: str
    diff_preview: str
    applied_to_host: bool = False


class AgentRunResponse(BaseModel):
    id: int
    repository_id: int
    agent_role: str
    goal: str
    status: str
    steps: List[AgentToolStep] = []
    proposed_patches: List[SandboxedPatchProposal] = []
    final_summary: str
    permission_tier: str = "proposed_modifications"
    approval_status: str = "pending_approval"
    estimated_tokens: int = 0
    created_at: datetime


class AgentApprovalRequest(BaseModel):
    decision: Literal["approved", "rejected"]
    reviewer_note: str = Field(default="", max_length=500)
