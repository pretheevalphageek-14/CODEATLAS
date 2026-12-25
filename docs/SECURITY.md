# Security Practices

## Phase 01 Controls

- Environment-based configuration via `.env` (excluded from Git via `.gitignore`).
- Explicit CORS allowlist (`CORS_ORIGINS`) configured on FastAPI.
- No hardcoded credentials or committed secrets.
- No untrusted repository code execution on the host system.

OAuth token encryption, repository-level isolation, rate limiting, and webhook signature verification will be implemented in Phases 02 and 07.
