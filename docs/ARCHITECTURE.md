# CODEATLAS Architecture

## Overview

CODEATLAS follows a modular monorepo architecture separating the Next.js frontend, FastAPI backend, and stateful data services (PostgreSQL, Qdrant, Redis).

```text
┌──────────────────────┐       HTTP / REST       ┌──────────────────────┐
│   Next.js Frontend   │ ──────────────────────► │   FastAPI Backend    │
│  (App Router, React) │ ◄────────────────────── │  (Thin API + Services)│
└──────────────────────┘                         └──────────┬───────────┘
                                                            │
                        ┌───────────────────┬───────────────┴──────────────┐
                        ▼                   ▼                              ▼
               ┌────────────────┐  ┌────────────────┐             ┌────────────────┐
               │   PostgreSQL   │  │     Qdrant     │             │     Redis      │
               │ (Metadata/SQL) │  │ (Code Vectors) │             │ (Jobs / Cache) │
               └────────────────┘  └────────────────┘             └────────────────┘
```

## Phase 01 Architectural Decisions

1. **Thin API Routes + Service Layer:** `backend/app/api/v1/` handles request/response validation via Pydantic schemas while delegating business logic to `backend/app/services/`.
2. **Typed Settings:** `backend/app/core/config.py` loads environment configuration through `pydantic-settings` with explicit CORS origin parsing.
3. **Zero Fabricated Metrics:** In Phase 01, the backend health endpoint reports actual runtime and configuration status, and the frontend dashboard displays honest empty states for unconnected repository metrics.
4. **Dark Developer UI System:** Near-black canvas (`#09090b`), dark charcoal sidebar (`#0f1014`), elevated cards (`#16181d`), subtle borders (`#262830`), electric blue primary accent (`#3b82f6`), and restrained violet secondary accent (`#8b5cf6`).
