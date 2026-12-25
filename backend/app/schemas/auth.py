"""Pydantic schemas for GitHub OAuth and user sessions."""

from typing import Optional
from pydantic import BaseModel


class UserOut(BaseModel):
    """Public user profile returned to frontend (never includes tokens)."""

    id: int
    username: str
    email: Optional[str] = None
    avatar_url: Optional[str] = None
    github_login: Optional[str] = None


class AuthStatusResponse(BaseModel):
    """Current authentication and GitHub OAuth configuration status."""

    authenticated: bool
    github_oauth_configured: bool
    user: Optional[UserOut] = None


class GitHubAuthorizeResponse(BaseModel):
    """GitHub OAuth authorization redirect URL."""

    authorize_url: str
    state: str
