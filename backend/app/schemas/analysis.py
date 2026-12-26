"""Pydantic schemas for Bug Detection and Pull Request Review."""

from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel


class BugFindingOut(BaseModel):
    """Static or AI-assisted bug finding."""

    id: int
    repository_id: int
    file_path: str
    line_number: int
    title: str
    description: str
    severity: str
    evidence: str
    suggested_correction: str
    verification_status: str
    rule_id: str
    created_at: datetime


class PullRequestSummaryOut(BaseModel):
    """Pull request metadata from GitHub."""

    number: int
    title: str
    state: str
    author_login: str
    html_url: str
    created_at: str


class ReviewFindingItem(BaseModel):
    """Single review comment/finding on a PR diff."""

    file_path: str
    severity: str
    category: str
    message: str


class PullRequestReviewRequest(BaseModel):
    """Request to analyze a specific pull request."""

    pr_number: int


class PullRequestReviewOut(BaseModel):
    """Pull request review report."""

    id: int
    repository_id: int
    pr_number: int
    pr_title: str
    author_login: str
    risk_level: str
    summary: str
    findings: List[ReviewFindingItem] = []
    changed_files_count: int
    created_at: datetime
