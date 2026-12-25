# API Reference

Base URL: `http://localhost:8000`

## Health Endpoints
- `GET /health` — Root health probe.
- `GET /api/v1/health` — Detailed service and dependency configuration status.

## Authentication (`/api/v1/auth`)
- `GET /api/v1/auth/status` — Returns `{ authenticated, github_oauth_configured, user }` (never exposes OAuth tokens).
- `GET /api/v1/auth/github/login` — Generates CSRF state and returns `{ authorize_url, state }`.
- `GET /api/v1/auth/github/callback` — Exchanges OAuth `code`, encrypts token with Fernet, upserts `User` + `GitHubAccount`, sets HTTP-only `codeatlas_session` cookie, and redirects to frontend.
- `POST /api/v1/auth/logout` — Clears session cookie.

## Repositories (`/api/v1/repositories`)
- `GET /api/v1/repositories` — Lists connected repositories accessible to the current user.
- `GET /api/v1/repositories/github` — Lists repositories from the authenticated user's GitHub account.
- `POST /api/v1/repositories` — Connects a repository (`{ "repository": "owner/repo", "branch": "main" }`) and syncs metadata + branches.
- `GET /api/v1/repositories/{repo_id}` — Returns repository metadata.
- `DELETE /api/v1/repositories/{repo_id}` — Removes a connected repository.
- `GET /api/v1/repositories/{repo_id}/branches` — Lists cached branches.
- `PATCH /api/v1/repositories/{repo_id}/branch` — Switches active branch (`{ "branch": "dev" }`).
- `GET /api/v1/repositories/{repo_id}/tree?branch=...` — Fetches recursive file/folder tree.
- `GET /api/v1/repositories/{repo_id}/file?path=...&branch=...` — Fetches decoded UTF-8 file content.
- `GET /api/v1/repositories/{repo_id}/commits?branch=...` — Fetches recent commit history.
- `GET /api/v1/repositories/{repo_id}/languages` — Fetches language byte breakdown.
