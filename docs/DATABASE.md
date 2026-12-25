# Database Schema

## Phase 01 Status
SQLAlchemy `Base` declarative metadata is initialized in `backend/app/database/session.py`, and PostgreSQL 16 is configured in `docker-compose.yml`.

Relational tables (`users`, `github_accounts`, `repositories`, `repository_branches`, `repository_files`, `code_chunks`, `analysis_reports`, `conversations`, `messages`, `indexing_jobs`, `pull_requests`, `security_findings`) and Alembic migrations will be introduced starting in Phase 02.
