"""Application configuration management using Pydantic Settings."""

import os
import sys
from functools import lru_cache
from pathlib import Path
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


def get_default_appdata_db_url() -> str:
    """Resolve OS-appropriate AppData directory for desktop SQLite persistence."""
    if sys.platform == "win32":
        base = Path(os.environ.get("LOCALAPPDATA", Path.home() / "AppData" / "Local"))
    elif sys.platform == "darwin":
        base = Path.home() / "Library" / "Application Support"
    else:
        base = Path(os.environ.get("XDG_DATA_HOME", Path.home() / ".local" / "share"))
    data_dir = base / "CODEATLAS"
    data_dir.mkdir(parents=True, exist_ok=True)
    db_path = (data_dir / "codeatlas.db").as_posix()
    return f"sqlite+aiosqlite:///{db_path}"


class Settings(BaseSettings):
    """Centralized application settings loaded from environment variables."""

    app_name: str = "CODEATLAS"
    app_env: str = "development"
    app_version: str = "1.1.0"
    github_webhook_secret: str = ""
    debug: bool = True

    backend_host: str = "127.0.0.1"
    backend_port: int = 8000
    cors_origins: str = "http://localhost:3000,http://tauri.localhost,tauri://localhost"
    frontend_url: str = "http://localhost:3000"

    database_url: str = get_default_appdata_db_url()
    redis_url: str = "redis://localhost:6379/0"
    qdrant_url: str = "http://localhost:6333"

    github_client_id: str = ""
    github_client_secret: str = ""
    github_redirect_uri: str = "http://localhost:8000/api/v1/auth/github/callback"
    jwt_secret_key: str = "dev-insecure-jwt-secret-change-in-production"
    token_encryption_key: str = ""

    openai_api_key: str = ""
    openai_chat_model: str = "gpt-4o-mini"
    openai_embedding_model: str = "text-embedding-3-small"
    openai_embedding_dim: int = 1536
    qdrant_collection: str = "repository_code_embeddings"

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origins_list(self) -> List[str]:
        """Parse comma-separated CORS origins into a clean list."""
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def github_oauth_configured(self) -> bool:
        """Return True when GitHub OAuth client ID and secret are configured."""
        return bool(self.github_client_id.strip() and self.github_client_secret.strip())

    @property
    def openai_configured(self) -> bool:
        """Return True when an OpenAI API key is configured."""
        return bool(self.openai_api_key.strip())


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings instance."""
    return Settings()
