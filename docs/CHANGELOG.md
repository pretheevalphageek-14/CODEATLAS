# Changelog

## Phase 04 — AI Infrastructure (`0.4.0`)
- Added OpenAI embedding service (`embedding_service.py`) and Qdrant vector store service (`vector_store_service.py`) managing `repository_code_embeddings` with mandatory `repository_id` isolation.
- Implemented hybrid retrieval (`retrieval_service.py`) combining Qdrant semantic search, keyword scoring, Reciprocal Rank Fusion (RRF), dependency-aware context expansion, and grounded context construction.
- Integrated optional automatic vector sync into the background indexing pipeline (`indexing_service.py`).
- Exposed `GET /api/v1/ai/status`, `POST /api/v1/repositories/{id}/embeddings/sync`, and `POST /api/v1/repositories/{id}/retrieve`.
- Added Phase 04 unit & integration tests (`test_phase4_retrieval.py`).

## Phase 03 — Code Intelligence (`0.3.0`)
- Added file filtering, language detection, Tree-sitter AST parsing, semantic chunking, dependency extraction, and async indexing jobs.

## Phase 02 — GitHub Integration (`0.2.0`)
- Added GitHub OAuth, encrypted token storage, repository/branch/file/commit APIs, and repository explorer UI.

## Phase 01 — Foundation (`0.1.0`)
- Initialized monorepo structure, FastAPI backend, Next.js 15 dark developer SaaS UI shell, Docker Compose, and baseline documentation.
