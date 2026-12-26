"""Hybrid retrieval (semantic + keyword + dependency expansion) and context construction."""

import re
from typing import Dict, List, Set, Tuple

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.models.intelligence import CodeChunk, FileDependency
from app.schemas.retrieval import RetrievalResponse, RetrievedChunk
from app.services.embedding_service import embed_texts
from app.services.vector_store_service import (
    is_qdrant_reachable,
    search_repository_vectors,
)

TOKEN_RE = re.compile(r"[A-Za-z0-9_./-]+")
MAX_CONTEXT_CHARS = 18000


def _tokenize_query(query: str) -> List[str]:
    return [t.lower() for t in TOKEN_RE.findall(query) if len(t) >= 2]


def _score_keyword_chunk(chunk: CodeChunk, terms: List[str]) -> float:
    if not terms:
        return 0.0
    symbol_l = chunk.symbol_name.lower()
    path_l = chunk.file_path.lower()
    content_l = chunk.content.lower()

    score = 0.0
    for term in terms:
        if term in symbol_l:
            score += 3.0
        if term in path_l:
            score += 2.0
        if term in content_l:
            score += 1.0
    return score


def build_context_text(chunks: List[RetrievedChunk], max_chars: int = MAX_CONTEXT_CHARS) -> str:
    """Format retrieved chunks into a grounded evidence context block."""
    sections: List[str] = []
    total_chars = 0

    for chunk in chunks:
        header = (
            f"--- [{chunk.file_path}:{chunk.start_line}-{chunk.end_line}] "
            f"({chunk.symbol_type} {chunk.symbol_name}, source={chunk.retrieval_source}) ---"
        )
        block = f"{header}\n{chunk.content}\n"
        if total_chars + len(block) > max_chars and sections:
            break
        sections.append(block)
        total_chars += len(block)

    return "\n".join(sections)


async def retrieve_repository_context(
    db: AsyncSession,
    repository_id: int,
    query: str,
    top_k: int,
    include_dependencies: bool,
    settings: Settings,
) -> RetrievalResponse:
    """Run hybrid retrieval (semantic + keyword) with dependency-aware expansion."""
    all_chunks = (
        await db.execute(
            select(CodeChunk).where(CodeChunk.repository_id == repository_id)
        )
    ).scalars().all()

    if not all_chunks:
        return RetrievalResponse(
            repository_id=repository_id,
            query=query,
            mode="keyword_only",
            results=[],
            context_text="",
        )

    chunk_by_id: Dict[int, CodeChunk] = {c.id: c for c in all_chunks}
    terms = _tokenize_query(query)

    # 1. Keyword ranking
    keyword_scored: List[Tuple[int, float]] = []
    for chunk in all_chunks:
        kw_score = _score_keyword_chunk(chunk, terms)
        if kw_score > 0:
            keyword_scored.append((chunk.id, kw_score))
    keyword_scored.sort(key=lambda x: x[1], reverse=True)
    keyword_top = keyword_scored[: top_k * 2]

    # 2. Semantic ranking (when OpenAI + Qdrant are available)
    semantic_top: List[Tuple[int, float]] = []
    used_semantic = False
    if settings.openai_configured and await is_qdrant_reachable(settings):
        try:
            query_vec = (await embed_texts([query], settings))[0]
            hits = await search_repository_vectors(
                repository_id=repository_id,
                query_vector=query_vec,
                top_k=top_k * 2,
                settings=settings,
            )
            semantic_top = [
                (h["chunk_id"], h["score"])
                for h in hits
                if h["chunk_id"] in chunk_by_id
            ]
            used_semantic = True
        except Exception:
            used_semantic = False

    # 3. Reciprocal Rank Fusion (RRF)
    rrf_scores: Dict[int, float] = {}
    kw_ids: Set[int] = set()
    sem_ids: Set[int] = set()

    for rank, (cid, _) in enumerate(keyword_top, start=1):
        kw_ids.add(cid)
        rrf_scores[cid] = rrf_scores.get(cid, 0.0) + (1.0 / (60 + rank))

    for rank, (cid, _) in enumerate(semantic_top, start=1):
        sem_ids.add(cid)
        rrf_scores[cid] = rrf_scores.get(cid, 0.0) + (1.2 / (60 + rank))

    ranked_ids = sorted(rrf_scores.keys(), key=lambda cid: rrf_scores[cid], reverse=True)[
        :top_k
    ]

    results: List[RetrievedChunk] = []
    included_ids: Set[int] = set()
    top_files: Set[str] = set()

    for cid in ranked_ids:
        c = chunk_by_id[cid]
        included_ids.add(cid)
        top_files.add(c.file_path)
        source = (
            "hybrid"
            if (cid in kw_ids and cid in sem_ids)
            else ("semantic" if cid in sem_ids else "keyword")
        )
        results.append(
            RetrievedChunk(
                chunk_id=c.id,
                file_path=c.file_path,
                language=c.language,
                symbol_name=c.symbol_name,
                symbol_type=c.symbol_type,
                start_line=c.start_line,
                end_line=c.end_line,
                content=c.content,
                score=round(rrf_scores[cid], 6),
                retrieval_source=source,
            )
        )

    # 4. Dependency-aware context expansion
    if include_dependencies and top_files:
        deps = (
            await db.execute(
                select(FileDependency).where(
                    FileDependency.repository_id == repository_id,
                    FileDependency.source_path.in_(list(top_files)),
                    FileDependency.is_internal.is_(True),
                )
            )
        ).scalars().all()

        target_tokens = {
            d.target_module.lstrip("./").replace(".", "/")
            for d in deps
            if d.target_module
        }

        added_deps = 0
        for chunk in all_chunks:
            if added_deps >= 2:
                break
            if chunk.id in included_ids:
                continue
            normalized_path = chunk.file_path.replace("\\", "/")
            if any(tok and tok in normalized_path for tok in target_tokens):
                included_ids.add(chunk.id)
                added_deps += 1
                results.append(
                    RetrievedChunk(
                        chunk_id=chunk.id,
                        file_path=chunk.file_path,
                        language=chunk.language,
                        symbol_name=chunk.symbol_name,
                        symbol_type=chunk.symbol_type,
                        start_line=chunk.start_line,
                        end_line=chunk.end_line,
                        content=chunk.content,
                        score=0.005,
                        retrieval_source="dependency",
                    )
                )

    context_text = build_context_text(results)
    return RetrievalResponse(
        repository_id=repository_id,
        query=query,
        mode="hybrid" if used_semantic else "keyword_only",
        results=results,
        context_text=context_text,
    )
