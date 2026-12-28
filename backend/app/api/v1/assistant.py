"""AI Codebase Assistant conversation and RAG endpoints."""

import json
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.security import get_optional_user_id
from app.database.session import get_db
from app.models.assistant import Conversation, Message
from app.schemas.assistant import (
    AskAssistantRequest,
    ConversationDetailOut,
    ConversationOut,
    CreateConversationRequest,
    MessageOut,
    SourceCitation,
)
from app.services.ai_context_service import build_kg_and_studio_context
from app.services.ai_service import generate_grounded_answer
from app.services.repository_service import (
    get_accessible_repository,
    list_accessible_repositories,
)
from app.services.retrieval_service import retrieve_repository_context

router = APIRouter(prefix="/assistant", tags=["AI Assistant"])


def _serialize_message(msg: Message) -> MessageOut:
    citations = [
        SourceCitation.model_validate(item)
        for item in json.loads(msg.citations_json or "[]")
    ]
    follow_ups = [str(x) for x in json.loads(msg.follow_ups_json or "[]")]
    return MessageOut(
        id=msg.id,
        conversation_id=msg.conversation_id,
        role=msg.role,
        content=msg.content,
        citations=citations,
        follow_ups=follow_ups,
        created_at=msg.created_at,
    )


@router.get("/conversations", response_model=List[ConversationOut])
async def list_conversations(
    repository_id: Optional[int] = Query(None),
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> List[ConversationOut]:
    """List AI assistant conversations for accessible repositories."""
    repos = await list_accessible_repositories(db, user_id)
    repo_ids = [r.id for r in repos]
    if not repo_ids:
        return []
    stmt = select(Conversation).where(Conversation.repository_id.in_(repo_ids))
    if repository_id is not None:
        stmt = stmt.where(Conversation.repository_id == repository_id)
    rows = (
        await db.execute(stmt.order_by(Conversation.updated_at.desc()))
    ).scalars().all()
    return [ConversationOut.model_validate(c, from_attributes=True) for c in rows]


@router.post(
    "/conversations",
    response_model=ConversationOut,
    status_code=status.HTTP_201_CREATED,
)
async def create_conversation(
    payload: CreateConversationRequest,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> ConversationOut:
    """Create a new conversation bound to a repository."""
    repo = await get_accessible_repository(db, payload.repository_id, user_id)
    conv = Conversation(
        repository_id=repo.id,
        user_id=user_id,
        title=payload.title.strip() or f"{repo.name} Q&A",
    )
    db.add(conv)
    await db.commit()
    await db.refresh(conv)
    return ConversationOut.model_validate(conv, from_attributes=True)


@router.get("/conversations/{conversation_id}", response_model=ConversationDetailOut)
async def get_conversation(
    conversation_id: int,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> ConversationDetailOut:
    """Fetch a conversation and its full message history."""
    conv = (
        await db.execute(select(Conversation).where(Conversation.id == conversation_id))
    ).scalar_one_or_none()
    if conv is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found."
        )
    await get_accessible_repository(db, conv.repository_id, user_id)
    msgs = (
        await db.execute(
            select(Message)
            .where(Message.conversation_id == conv.id)
            .order_by(Message.created_at.asc())
        )
    ).scalars().all()
    return ConversationDetailOut(
        id=conv.id,
        repository_id=conv.repository_id,
        title=conv.title,
        created_at=conv.created_at,
        updated_at=conv.updated_at,
        messages=[_serialize_message(m) for m in msgs],
    )


@router.post(
    "/conversations/{conversation_id}/messages",
    response_model=MessageOut,
)
async def ask_assistant(
    conversation_id: int,
    payload: AskAssistantRequest,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> MessageOut:
    """Retrieve repository evidence and generate a cited assistant response."""
    conv = (
        await db.execute(select(Conversation).where(Conversation.id == conversation_id))
    ).scalar_one_or_none()
    if conv is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found."
        )
    repo = await get_accessible_repository(db, conv.repository_id, user_id)

    prev_msgs = (
        await db.execute(
            select(Message)
            .where(Message.conversation_id == conv.id)
            .order_by(Message.created_at.asc())
        )
    ).scalars().all()
    history = [{"role": m.role, "content": m.content} for m in prev_msgs]

    effective_query = (
        f"{payload.question} {payload.focus_file}"
        if payload.focus_file
        else payload.question
    )

    retrieval = await retrieve_repository_context(
        db=db,
        repository_id=repo.id,
        query=effective_query,
        top_k=8,
        include_dependencies=True,
        settings=settings,
    )

    kg_context, _ = await build_kg_and_studio_context(
        db=db,
        repository_id=repo.id,
        retrieved_chunks=retrieval.results,
        focus_file=payload.focus_file,
    )

    answer, citations, follow_ups = await generate_grounded_answer(
        question=payload.question,
        repo_full_name=repo.full_name,
        context_text=retrieval.context_text,
        retrieved_chunks=retrieval.results,
        history=history,
        settings=settings,
        kg_context=kg_context,
        reasoning_mode=payload.reasoning_mode,
    )

    user_msg = Message(
        conversation_id=conv.id,
        role="user",
        content=payload.question,
    )
    assistant_msg = Message(
        conversation_id=conv.id,
        role="assistant",
        content=answer,
        citations_json=json.dumps([c.model_dump() for c in citations]),
        follow_ups_json=json.dumps(follow_ups),
    )
    db.add_all([user_msg, assistant_msg])
    await db.commit()
    await db.refresh(assistant_msg)
    return _serialize_message(assistant_msg)
