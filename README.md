# CODEATLAS

**Navigate. Understand. Debug. Build.**

CODEATLAS is an AI-powered codebase intelligence platform designed to help developers connect GitHub repositories, explore software architecture, understand unfamiliar codebases, detect potential bugs and security vulnerabilities, review pull requests, and generate technical documentation.

---

## Current Status: Phase 01 — Foundation

Phase 01 establishes the core monorepo architecture, dark developer SaaS UI shell, FastAPI backend with health endpoints, infrastructure configuration, and documentation baseline.

> [!NOTE]
> All repository metrics in Phase 01 are rendered with honest empty states (`0` / `N/A`) until GitHub integration and repository indexing are implemented in Phases 02–04.

---

## Tech Stack

- **Frontend:** Next.js 15 (App Router), TypeScript, Tailwind CSS, Lucide React, Framer Motion, Zustand, TanStack Query
- **Backend:** Python 3.12, FastAPI, Pydantic v2, SQLAlchemy 2.0, Alembic, HTTPX, Pytest
- **Data Infrastructure (Configured):** PostgreSQL 16, Qdrant, Redis 7
- **Containerization:** Docker & Docker Compose

---

## Project Structure

```text
CODEATLAS/
├── backend/                # FastAPI service, schemas, services, tests
├── frontend/               # Next.js 15 App Router dashboard & design system
├── docs/                   # Architecture, API, DB, Security, AI Pipeline docs
├── docker-compose.yml      # Local multi-service infrastructure definition
├── .env.example            # Environment variable template
└── README.md
```

---

## Quick Start (Local Development)

### 1. Environment Setup

```bash
cp .env.example .env
```

### 2. Run the Backend

```bash
cd backend
python -m venv .venv
# Windows:
.venv\Scripts\activate
# macOS/Linux:
# source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Verify: `http://localhost:8000/api/v1/health`

### 3. Run the Frontend

```bash
cd frontend
npm install
npm run dev
```

Open: `http://localhost:3000/dashboard`

### 4. Run with Docker Compose (Optional)

```bash
docker compose up --build
```

---

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [API Reference](docs/API.md)
- [Database Schema](docs/DATABASE.md)
- [AI Pipeline](docs/AI_PIPELINE.md)
- [Security](docs/SECURITY.md)
- [Development Guide](docs/DEVELOPMENT.md)
- [Changelog](docs/CHANGELOG.md)
