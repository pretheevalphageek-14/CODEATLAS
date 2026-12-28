"""Tests for Phase 06 Advanced AI Code Assistant (KG + Reverse Engineering context)."""

import json
import pytest

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.database.session import Base
from app.models.knowledge_graph import KGEdge
from app.models.repository import Repository
from app.models.reverse_engineering import ReverseEngineeringReport
from app.schemas.retrieval import RetrievedChunk
from app.services.ai_context_service import build_kg_and_studio_context


@pytest.mark.asyncio
async def test_kg_and_studio_context_enrichment():
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    session_factory = async_sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)

    try:
        async with session_factory() as session:
            repo = Repository(
                name="atlas",
                full_name="org/atlas",
                owner="org",
                html_url="https://github.com/org/atlas",
                default_branch="main",
                is_private=False,
            )
            session.add(repo)
            await session.flush()

            session.add(
                KGEdge(
                    repository_id=repo.id,
                    source_key="file:app/api/auth.py",
                    target_key="file:app/services/token.py",
                    edge_type="IMPORTS",
                )
            )
            session.add(
                ReverseEngineeringReport(
                    repository_id=repo.id,
                    scan_mode="deep_analysis",
                    status="completed",
                    summary="Deep Analysis completed for org/atlas",
                    api_endpoints_json=json.dumps(
                        [{"method": "POST", "path": "/api/v1/auth/login"}]
                    ),
                    database_models_json=json.dumps([{"model_name": "User"}]),
                )
            )
            await session.commit()

            chunks = [
                RetrievedChunk(
                    chunk_id=1,
                    file_id=1,
                    file_path="app/api/auth.py",
                    language="Python",
                    symbol_name="login",
                    symbol_type="function",
                    start_line=10,
                    end_line=25,
                    content="def login(): pass",
                    score=0.95,
                    retrieval_source="keyword",
                )
            ]

            context_text, edge_count = await build_kg_and_studio_context(
                db=session,
                repository_id=repo.id,
                retrieved_chunks=chunks,
                focus_file="app/api/auth.py",
            )

            assert edge_count == 1
            assert "file:app/api/auth.py --[IMPORTS]--> file:app/services/token.py" in context_text
            assert "POST /api/v1/auth/login" in context_text
            assert "User" in context_text
    finally:
        await engine.dispose()
