"""Pydantic schemas for AI Codebase Assistant conversations and citations."""

from datetime import datetime
from typing import List, Literal, Optional
from pydantic import BaseModel, Field


class SourceCitation(BaseModel):
    """Exact source-code citation attached to an assistant response."""

    file_path: str
    start_line: int
    end_line: int
    symbol_name: str
    retrieval_source: str


class CreateConversationRequest(BaseModel):
    """Create a new repository-scoped AI conversation."""

    repository_id: int
    title: str = Field(default="Codebase Q&A", max_length=255)


class AskAssistantRequest(BaseModel):
    """Send a question to the repository AI assistant."""

    question: str = Field(..., min_length=2, max_length=4000)
    focus_file: Optional[str] = Field(default=None, max_length=500)
    reasoning_mode: Literal["standard", "architecture", "debugging"] = "standard"


class MessageOut(BaseModel):
    """Serialized conversation message with citations and follow-ups."""

    id: int
    conversation_id: int
    role: str
    content: str
    citations: List[SourceCitation] = []
    follow_ups: List[str] = []
    created_at: datetime


class ConversationOut(BaseModel):
    """Conversation metadata."""

    id: int
    repository_id: int
    title: str
    created_at: datetime
    updated_at: datetime


class ConversationDetailOut(ConversationOut):
    """Conversation with full message history."""

    messages: List[MessageOut] = []
