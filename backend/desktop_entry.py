"""PyInstaller-compatible desktop entrypoint for the CODEATLAS FastAPI sidecar."""

import argparse
import json
import os
import secrets
import sys
from pathlib import Path

from cryptography.fernet import Fernet


def _get_appdata_dir() -> Path:
    if sys.platform == "win32":
        base = Path(os.environ.get("LOCALAPPDATA", Path.home() / "AppData" / "Local"))
    elif sys.platform == "darwin":
        base = Path.home() / "Library" / "Application Support"
    else:
        base = Path(os.environ.get("XDG_DATA_HOME", Path.home() / ".local" / "share"))
    data_dir = base / "CODEATLAS"
    data_dir.mkdir(parents=True, exist_ok=True)
    return data_dir


def _redirect_stdio_if_windowless(data_dir: Path) -> None:
    """Prevent uvicorn/logging crashes under PyInstaller --noconsole when stdio is None."""
    if sys.stdout is None or sys.stderr is None:
        log_file = open(data_dir / "sidecar.log", "a", encoding="utf-8")
        if sys.stdout is None:
            sys.stdout = log_file
        if sys.stderr is None:
            sys.stderr = log_file


def _ensure_install_secrets(data_dir: Path) -> None:
    """Generate and persist random per-install secrets in AppData if not set."""
    if os.environ.get("JWT_SECRET_KEY") and os.environ.get("TOKEN_ENCRYPTION_KEY"):
        return

    keys_file = data_dir / ".keys.json"
    keys: dict[str, str] = {}
    if keys_file.exists():
        try:
            keys = json.loads(keys_file.read_text(encoding="utf-8"))
        except Exception:
            keys = {}

    changed = False
    if not keys.get("JWT_SECRET_KEY"):
        keys["JWT_SECRET_KEY"] = secrets.token_urlsafe(48)
        changed = True
    if not keys.get("TOKEN_ENCRYPTION_KEY"):
        keys["TOKEN_ENCRYPTION_KEY"] = Fernet.generate_key().decode("utf-8")
        changed = True

    if changed:
        keys_file.write_text(json.dumps(keys), encoding="utf-8")

    os.environ.setdefault("JWT_SECRET_KEY", keys["JWT_SECRET_KEY"])
    os.environ.setdefault("TOKEN_ENCRYPTION_KEY", keys["TOKEN_ENCRYPTION_KEY"])
    os.environ.setdefault("APP_ENV", "production")
    os.environ.setdefault("DEBUG", "false")


def main() -> None:
    parser = argparse.ArgumentParser(description="CODEATLAS Desktop Backend Sidecar")
    parser.add_argument("--port", type=int, default=8000, help="Loopback port to bind")
    args = parser.parse_args()

    data_dir = _get_appdata_dir()
    _redirect_stdio_if_windowless(data_dir)
    _ensure_install_secrets(data_dir)

    import uvicorn
    from app.main import app

    uvicorn.run(
        app,
        host="127.0.0.1",
        port=args.port,
        log_level="warning",
        log_config=None,
    )


if __name__ == "__main__":
    main()
