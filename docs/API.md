# API Reference

Base URL: `http://localhost:8000`

## Health Endpoints

### `GET /health`
Root health probe for containers and load balancers.

### `GET /api/v1/health`
Returns structured service status, version, environment, active phase, UTC timestamp, and dependency configuration status (`postgresql`, `redis`, `qdrant`).

Example response:
```json
{
  "status": "healthy",
  "service": "CODEATLAS API",
  "version": "0.1.0",
  "environment": "development",
  "phase": "01-foundation",
  "timestamp": "2026-12-25T09:53:16Z",
  "dependencies": {
    "postgresql": {
      "status": "configured",
      "detail": "Database URL configured (live connection check added in Phase 02)"
    },
    "redis": {
      "status": "configured",
      "detail": "Redis URL configured"
    },
    "qdrant": {
      "status": "configured",
      "detail": "Qdrant URL configured (vector indexing added in Phase 04)"
    }
  }
}
```
