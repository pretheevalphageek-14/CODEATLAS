# Changelog

## Phase 03 — Code Intelligence (`0.3.0`)
- Added file filtering (`file_filter.py`) excluding dependency directories, binary/asset files, lockfiles, minified files, oversized files, and sensitive `.env`/key files, plus language detection.
- Integrated Tree-sitter (`tree-sitter`, `tree-sitter-python`, `tree-sitter-javascript`, `tree-sitter-typescript`) in `ast_parser.py` for AST parsing, logical semantic chunking (functions, classes, methods, types), and import/module dependency extraction.
- Added ORM models (`RepositoryFile`, `CodeChunk`, `FileDependency`, `IndexingJob`) and asynchronous background indexing pipeline (`indexing_service.py`) with progress tracking, incremental SHA-based indexing, and job cancellation.
- Exposed `/api/v1/indexing/overview` and `/api/v1/repositories/{id}/index`, `/intelligence`, `/chunks`, `/dependencies`, and `/indexing/jobs/*` endpoints.
- Integrated live indexing controls, progress bar, AST Symbol & Dependency tabs in `/repositories/[id]`, and live Indexed Files & Indexing Activity in `/dashboard`.

## Phase 02 — GitHub Integration (`0.2.0`)
- Added SQLAlchemy async ORM models (`User`, `GitHubAccount`, `Repository`, `RepositoryBranch`).
- Implemented Fernet token encryption and HTTP-only JWT session cookies.
- Implemented GitHub OAuth endpoints and repository management/explorer endpoints with per-user private repository isolation.

## Phase 01 — Foundation (`0.1.0`)
- Initialized monorepo structure, FastAPI backend, Next.js 15 dark developer SaaS UI shell, Docker Compose, and baseline documentation.
