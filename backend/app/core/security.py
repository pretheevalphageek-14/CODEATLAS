"""Cryptographic utilities for JWT sessions and encrypted GitHub token storage."""

import base64
import hashlib
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional

import jwt
from cryptography.fernet import Fernet, InvalidToken
from fastapi import Depends, HTTPException, Request, status

from app.core.config import Settings, get_settings

SESSION_COOKIE_NAME = "codeatlas_session"
JWT_ALGORITHM = "HS256"


def _get_fernet(settings: Settings) -> Fernet:
    """Build a Fernet instance from TOKEN_ENCRYPTION_KEY or derive one in dev."""
    raw_key = settings.token_encryption_key.strip()
    if raw_key:
        return Fernet(raw_key.encode("utf-8"))
    # Derive a deterministic 32-byte key from jwt_secret_key for local dev only
    digest = hashlib.sha256(settings.jwt_secret_key.encode("utf-8")).digest()
    return Fernet(base64.urlsafe_b64encode(digest))


def encrypt_token(plain_token: str, settings: Settings) -> str:
    """Encrypt a sensitive OAuth access token for database storage."""
    if not plain_token:
        raise ValueError("Cannot encrypt an empty token")
    fernet = _get_fernet(settings)
    return fernet.encrypt(plain_token.encode("utf-8")).decode("utf-8")


def decrypt_token(encrypted_token: str, settings: Settings) -> str:
    """Decrypt a stored OAuth access token. Never log the return value."""
    fernet = _get_fernet(settings)
    try:
        return fernet.decrypt(encrypted_token.encode("utf-8")).decode("utf-8")
    except InvalidToken as exc:
        raise ValueError("Failed to decrypt stored GitHub token") from exc


def create_session_jwt(
    user_id: int,
    username: str,
    settings: Settings,
    expires_hours: int = 24 * 7,
) -> str:
    """Create a signed JWT for authenticated user sessions."""
    now = datetime.now(timezone.utc)
    payload: Dict[str, Any] = {
        "sub": str(user_id),
        "username": username,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(hours=expires_hours)).timestamp()),
    }
    return jwt.encode(payload, settings.jwt_secret_key, algorithm=JWT_ALGORITHM)


def decode_session_jwt(token: str, settings: Settings) -> Optional[Dict[str, Any]]:
    """Decode and validate a session JWT, returning None if invalid or expired."""
    try:
        return jwt.decode(token, settings.jwt_secret_key, algorithms=[JWT_ALGORITHM])
    except jwt.PyJWTError:
        return None


def extract_session_token(request: Request) -> Optional[str]:
    """Read session JWT from Authorization header or HTTP-only cookie."""
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        return auth_header.removeprefix("Bearer ").strip()
    return request.cookies.get(SESSION_COOKIE_NAME)


async def get_optional_user_id(
    request: Request,
    settings: Settings = Depends(get_settings),
) -> Optional[int]:
    """Return authenticated user_id if a valid session token is present, else None."""
    token = extract_session_token(request)
    if not token:
        return None
    payload = decode_session_jwt(token, settings)
    if not payload or "sub" not in payload:
        return None
    try:
        return int(payload["sub"])
    except (TypeError, ValueError):
        return None


async def require_user_id(
    user_id: Optional[int] = Depends(get_optional_user_id),
) -> int:
    """Require an authenticated user session."""
    if user_id is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
        )
    return user_id
