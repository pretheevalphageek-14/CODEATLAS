# Changelog

## Workstation Stages 2–12 — Complete AI Desktop Engineering Workstation (`2.1.0`)
- **Stage 2 (Code Intelligence):** Added AST body hashing for duplicate code detection, Knowledge Graph dead symbol candidate detection, and index job versioning (`/code-intelligence`).
- **Stage 3 & 9 (Performance & Stack-Trace Intelligence):** Added N+1 query detection, blocking async I/O detection, unbounded query detection (`/performance`), and stack-trace frame correlation against indexed symbols & KG edges (`/assistant/explain-stack-trace`).
- **Stage 4, 6, 7 (Architecture Simulator, Git & Supply Chain):** Added non-mutating hypothetical architecture simulator (`/architecture/simulate`), external package supply-chain inventory (`/security/supply-chain`), Conventional Commit assistant, and PR changelog generator (`/git`).
- **Stage 8 & 11 (API Explorer, DB Intelligence, Time Machine, Comparison):** Added `/api-explorer` with OpenAPI 3.1 export, `/database` schema intelligence, `/history` Codebase Time Machine, and `/compare` cross-repository comparison.
- **Stage 10 (Agent Safety & Permissions):** Added `permission_tier`, `approval_status`, `estimated_tokens`, human approval checkpoints (`/agents/runs/{run_id}/approve`), and specialist roles (`documentation_specialist`, `performance_specialist`, `testing_specialist`).

## Workstation Stage 1 — Desktop Foundation & Native Workspace (`2.1.0-stage1`)
- **Multi-Workspace Management:** Added `Workspace` ORM model, `/api/v1/workspaces` CRUD + `/backup` & `/restore` endpoints, and `/workspaces` UI (`WorkspaceManager`) supporting multiple open repositories, layout modes (`standard` / `split`), and JSON backup/restore.
- **Command Palette (`Ctrl+K`):** Added interactive keyboard-navigable `CommandPalette` modal in `AppShell` for instant route navigation and repository switching.

## CODEATLAS 2.0 — Phases 01–14 (`2.0.0`)
- **Phase 01 (Repository Ingestion Engine):** Unified incremental ingestion with manifest diffing, retry handling, and local/GitHub exclusion controls.
- **Phase 02 (Repository Intelligence Engine & Knowledge Graph):** Normalized `KGNode` and `KGEdge` graph shared across all CODEATLAS 2.0 pillars, with AST call/inheritance extraction and `/knowledge-graph` APIs.
- **Phase 03 (Interactive Architecture Visualization Engine):** Multi-level architecture views (`file`, `module`, `call_graph`, `inheritance`) with Knowledge Graph neighbor inspection.
- **Phase 04 (Reverse Engineering Studio):** Three-tier analysis (`quick_scan`, `deep_analysis`, `forensic_analysis`) for technology fingerprinting, API/DB schema discovery, execution flows, forensic findings, and Markdown dossier export (`/reverse-engineering`).
- **Phase 05 (Behavioral & Execution Intelligence):** Static branching complexity, async/concurrency detection, side-effect boundaries, and upstream/downstream KG path tracing (`/behavioral`).
- **Phase 06 (Advanced AI Code Assistant):** Enriched RAG responses with 1-hop Knowledge Graph edges, Reverse Engineering Studio context, `reasoning_mode` (`standard`, `architecture`, `debugging`), and `focus_file` targeting.
- **Phase 07 (Autonomous AI Agent System):** Sandboxed, read-only tool orchestration (`search_knowledge_graph`, `retrieve_code_evidence`, `inspect_behavioral_and_findings`) with review-only patch proposals (`applied_to_host=False`, `/agents`).
- **Phase 08 (AI Code Review & Debugging):** Knowledge Graph blast-radius regression checks for PRs and local unified diffs (`/reviews/analyze-diff`), plus KG caller/callee debugging context (`/bugs/debug-context`).
- **Phase 09 (Automated Testing & Refactoring):** Untested source file gap analyzer, AST-grounded `pytest`/`vitest` skeleton generator, and safe refactoring planner (`/testing`).
- **Phase 10 (Security Intelligence Center):** Aggregated security telemetry and Knowledge Graph upstream attack-surface exposure (`/security/overview`).
- **Phase 11 (Developer Analytics):** Knowledge Graph `fan_in`/`fan_out` coupling hubs and technical debt indicators (`/analytics/coupling`).
- **Phase 12 (Documentation & Knowledge Center):** Enriched Markdown generation with Knowledge Graph hubs and Reverse Engineering API/DB discoveries, saved artifact history, and clipboard copy.
- **Phase 13 (Advanced GitHub Integration):** GitHub token/webhook diagnostics, PR review counts, and remote branch sync (`/github/status`, `/github/sync-branches`).
- **Phase 14 (Platform Optimization & Deployment):** End-to-end OpenAPI route integrity verification, security header validation, CI/CD & Docker readiness, and `2.0.0` release documentation.

## Desktop Phases D03–D07 — Complete Desktop Application (`1.1.0`)
- **Phase D03 (Native Project Management):** Added `local_project_service.py`, `/api/v1/local-projects/*`, native Tauri folder picker (`pickLocalFolder`), and Welcome Screen (`/`).
- **Phase D04 (Managed Backend Lifecycle):** Implemented OS AppData SQLite persistence (`get_default_appdata_db_url`), dynamic loopback port allocation, managed FastAPI startup/shutdown in `src-tauri/src/lib.rs`, and dynamic `resolveBackendUrl()` in the frontend.
- **Phase D05 (Desktop Intelligence):** Unified `indexing_service.py` and `/repositories/{id}/{tree,file,languages}` to support local projects seamlessly across AST parsing, architecture mapping, AI assistant, bug/security scans, docs, and analytics.
- **Phase D06 (Native Experience):** Added Tauri application menus (`File`, `Navigate`), global keyboard shortcuts (`Ctrl+K`, `Ctrl+1..8`), persistent UI preferences, bottom desktop status bar, native Save dialog, and desktop notifications.
- **Phase D07 (Packaging & Docs):** Configured Windows NSIS/MSI bundle settings in `tauri.conf.json`, added `scripts/build-desktop.ps1` and `docs/DESKTOP_PACKAGING.md`.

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
