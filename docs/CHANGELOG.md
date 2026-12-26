# Changelog

## Desktop Phase D02 — Tauri Desktop Foundation
- Integrated Tauri 2 (`@tauri-apps/api`, `@tauri-apps/cli`) and scaffolded `src-tauri/` (`Cargo.toml`, `tauri.conf.json`, `capabilities/default.json`, `src/main.rs`, `src/lib.rs`, `icons/icon.png`, `icons/icon.ico`).
- Configured Next.js static export (`output: "export"`, `images: { unoptimized: true }`) and migrated `/repositories/[id]/*` dynamic routes to static-export-compatible query-parameter routes (`/repositories/detail`, `/repositories/files`, `/repositories/architecture`).
- Added desktop startup splash (`StartupSplash`) and Tauri runtime bridge (`desktop.ts`) plus `http://tauri.localhost` and `tauri://localhost` CORS origins in FastAPI.

## Phases 05–10 — Complete Platform Delivery (`1.0.0`)
- **Phase 05 (AI Assistant):** Added `Conversation` and `Message` models, centralized `ai_service.py` with grounded `file:line` citations, `/api/v1/assistant/*` endpoints, and `/assistant` chat UI.
- **Phase 06 (Architecture Mapper):** Added `architecture_service.py` with `direct` vs `inferred` dependency edges and DFS cycle detection, `/api/v1/repositories/{id}/architecture`, and interactive `@xyflow/react` explorer at `/architecture` and `/repositories/[id]/architecture`.
- **Phase 07 (Bug Detection & PR Reviewer):** Added deterministic static bug scanning (`bug_detection_service.py`), GitHub PR diff & risk analysis + HMAC-SHA256 webhook verification (`review_service.py`), `/bugs`, and `/code-reviews` UIs.
- **Phase 08 (Security & Documentation):** Added secret/OWASP scanning (`security_service.py`), Markdown documentation generator (`documentation_service.py`), `/security`, and `/documentation` UIs with live editing & `.md` export.
- **Phase 09 (Analytics):** Added transparent repository health scoring (`analytics_service.py`), `/analytics` UI, and live Detected Issues + Health Score KPIs on `/dashboard`.
- **Phase 10 (Production Hardening & CI/CD):** Added `SecurityHeadersMiddleware`, `.github/workflows/ci.yml`, `docker-compose.prod.yml`, and comprehensive backend/frontend test suites.

## Phase 04 — AI Infrastructure (`0.4.0`)
- Added OpenAI embedding service, Qdrant vector store (`repository_code_embeddings`), and hybrid RRF retrieval.

## Phase 03 — Code Intelligence (`0.3.0`)
- Added file filtering, language detection, Tree-sitter AST parsing, semantic chunking, dependency extraction, and async indexing jobs.

## Phase 02 — GitHub Integration (`0.2.0`)
- Added GitHub OAuth, encrypted token storage, repository/branch/file/commit APIs, and repository explorer UI.

## Phase 01 — Foundation (`0.1.0`)
- Initialized monorepo structure, FastAPI backend, Next.js 15 dark developer SaaS UI shell, Docker Compose, and baseline documentation.
