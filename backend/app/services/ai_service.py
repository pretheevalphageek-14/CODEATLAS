"""Centralized AI reasoning service using OpenAI with grounded citations."""

import json
from typing import Dict, List, Tuple

from fastapi import HTTPException, status
from openai import AsyncOpenAI

from app.core.config import Settings
from app.schemas.assistant import SourceCitation
from app.schemas.retrieval import RetrievedChunk

SYSTEM_PROMPT = """You are CODEATLAS, an AI codebase intelligence assistant.
Answer the developer's question using ONLY the provided repository source-code evidence.
Rules:
1. Cite exact file paths and line numbers (e.g. `backend/app/main.py:12-28`) for every claim.
2. If the provided context does not contain enough information to answer confidently, explicitly say so instead of guessing.
3. Keep explanations concise, technical, and structured.
4. Suggest 2-3 relevant follow-up questions at the end as a JSON array under a `follow_ups` field if requested."""


async def generate_grounded_answer(
    question: str,
    repo_full_name: str,
    context_text: str,
    retrieved_chunks: List[RetrievedChunk],
    history: List[Dict[str, str]],
    settings: Settings,
    kg_context: str = "",
    reasoning_mode: str = "standard",
) -> Tuple[str, List[SourceCitation], List[str]]:
    """Generate a grounded codebase answer using OpenAI Chat Completions."""
    if not settings.openai_configured:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="OPENAI_API_KEY is not configured. Add it to .env to use the AI Assistant.",
        )

    if not retrieved_chunks:
        return (
            f"No indexed source-code evidence was found in `{repo_full_name}` matching your query. "
            "Please ensure the repository has been indexed and try refining your question.",
            [],
            [
                "Which files are indexed in this repository?",
                "What are the main modules in this codebase?",
            ],
        )

    client = AsyncOpenAI(api_key=settings.openai_api_key)
    messages: List[Dict[str, str]] = [
        {"role": "system", "content": SYSTEM_PROMPT},
    ]
    for turn in history[-6:]:
        messages.append({"role": turn["role"], "content": turn["content"]})

    mode_instruction = {
        "architecture": "Focus on module boundaries, dependency flows, and system structure.",
        "debugging": "Focus on control flow, error handling, edge cases, and potential root causes.",
    }.get(reasoning_mode, "Provide a clear, evidence-backed technical explanation.")

    kg_section = f"\n\n{kg_context}" if kg_context else ""
    user_prompt = (
        f"Repository: {repo_full_name}\n"
        f"Reasoning Mode: {reasoning_mode} ({mode_instruction})\n\n"
        f"Retrieved Source-Code Evidence:\n{context_text}{kg_section}\n\n"
        f"Developer Question: {question}\n\n"
        "Respond with a JSON object containing:\n"
        '- "answer": string (markdown explanation with `file_path:start-end` references)\n'
        '- "follow_ups": array of 2-3 short follow-up question strings'
    )
    messages.append({"role": "user", "content": user_prompt})

    response = await client.chat.completions.create(
        model=settings.openai_chat_model,
        messages=messages,  # type: ignore[arg-type]
        temperature=0.2,
        response_format={"type": "json_object"},
    )
    raw = response.choices[0].message.content or "{}"

    try:
        parsed = json.loads(raw)
        answer = str(parsed.get("answer") or raw)
        follow_ups = [str(x) for x in parsed.get("follow_ups", [])][:3]
    except json.JSONDecodeError:
        answer = raw
        follow_ups = []

    citations = [
        SourceCitation(
            file_path=c.file_path,
            start_line=c.start_line,
            end_line=c.end_line,
            symbol_name=c.symbol_name,
            retrieval_source=c.retrieval_source,
        )
        for c in retrieved_chunks[:6]
    ]
    return answer, citations, follow_ups
