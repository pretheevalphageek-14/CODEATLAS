# Development Guide

## Prerequisites

- Node.js 20+ (verified on v24.15.0)
- Python 3.12+ (verified on 3.12.10)
- Git
- Docker & Docker Compose (optional for local containerized services)

## Running Tests

### Backend (Pytest)

```bash
cd backend
.venv\Scripts\python.exe -m pytest -v
```

### Frontend (Vitest + TypeScript + Production Build)

```bash
cd frontend
npm test
npm run build
```
