# Changelog

## Phase 02 — GitHub Integration (`0.2.0`)
- Added SQLAlchemy async ORM models (`User`, `GitHubAccount`, `Repository`, `RepositoryBranch`).
- Implemented Fernet token encryption (`TOKEN_ENCRYPTION_KEY`) and HTTP-only JWT session cookies (`JWT_SECRET_KEY`).
- Implemented GitHub OAuth endpoints (`/api/v1/auth/*`) and repository management/explorer endpoints (`/api/v1/repositories/*`) with per-user private repository isolation.
- Built `/login`, `/repositories`, `/repositories/[id]`, and `/repositories/[id]/files` UI pages and wired live repository counts into `/dashboard`.
- Added 6 new backend tests covering encryption, JWTs, repository CRUD/explorer, and private repository isolation.

## Phase 01 — Foundation (`0.1.0`)
- Initialized monorepo structure (`frontend/`, `backend/`, `docs/`).
- Built FastAPI backend with `/health` and `/api/v1/health` endpoints.
- Built Next.js 15 dark developer SaaS UI shell and dashboard overview.
- Added `docker-compose.yml` and baseline documentation.
