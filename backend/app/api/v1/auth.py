"""GitHub OAuth and session authentication endpoints."""

import secrets
from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from fastapi.responses import RedirectResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.security import (
    SESSION_COOKIE_NAME,
    create_session_jwt,
    encrypt_token,
    get_optional_user_id,
)
from app.database.session import get_db
from app.models.user import GitHubAccount, User
from app.schemas.auth import AuthStatusResponse, GitHubAuthorizeResponse, UserOut
from app.services.github_service import GitHubService

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.get("/status", response_model=AuthStatusResponse)
async def auth_status(
    user_id: int | None = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> AuthStatusResponse:
    """Return current authentication state without exposing any tokens."""
    if user_id is None:
        return AuthStatusResponse(
            authenticated=False,
            github_oauth_configured=settings.github_oauth_configured,
            user=None,
        )

    user = (await db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
    if user is None:
        return AuthStatusResponse(
            authenticated=False,
            github_oauth_configured=settings.github_oauth_configured,
            user=None,
        )

    gh = (
        await db.execute(select(GitHubAccount).where(GitHubAccount.user_id == user.id))
    ).scalar_one_or_none()

    return AuthStatusResponse(
        authenticated=True,
        github_oauth_configured=settings.github_oauth_configured,
        user=UserOut(
            id=user.id,
            username=user.username,
            email=user.email,
            avatar_url=user.avatar_url,
            github_login=gh.github_login if gh else None,
        ),
    )


@router.get("/github/login", response_model=GitHubAuthorizeResponse)
async def github_login(
    settings: Settings = Depends(get_settings),
) -> GitHubAuthorizeResponse:
    """Return the GitHub OAuth authorization URL."""
    github = GitHubService(settings)
    state = secrets.token_urlsafe(24)
    authorize_url = github.build_authorize_url(state=state)
    return GitHubAuthorizeResponse(authorize_url=authorize_url, state=state)


@router.get("/github/callback")
async def github_callback(
    code: str = Query(..., min_length=1),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> RedirectResponse:
    """Handle GitHub OAuth callback, encrypt token, and set HTTP-only session cookie."""
    github = GitHubService(settings)
    token_data = await github.exchange_code_for_token(code)
    access_token = token_data["access_token"]
    scope = token_data.get("scope", "")

    gh_user = await github.get_authenticated_user(access_token)
    gh_id = int(gh_user["id"])
    gh_login = str(gh_user["login"])
    email = gh_user.get("email")
    avatar_url = gh_user.get("avatar_url")

    account = (
        await db.execute(
            select(GitHubAccount).where(GitHubAccount.github_user_id == gh_id)
        )
    ).scalar_one_or_none()

    encrypted = encrypt_token(access_token, settings)

    if account is None:
        user = User(username=gh_login, email=email, avatar_url=avatar_url)
        db.add(user)
        await db.flush()
        account = GitHubAccount(
            user_id=user.id,
            github_user_id=gh_id,
            github_login=gh_login,
            encrypted_access_token=encrypted,
            scope=scope,
        )
        db.add(account)
    else:
        user = (
            await db.execute(select(User).where(User.id == account.user_id))
        ).scalar_one()
        user.username = gh_login
        user.email = email
        user.avatar_url = avatar_url
        account.github_login = gh_login
        account.encrypted_access_token = encrypted
        account.scope = scope

    await db.commit()
    await db.refresh(user)

    session_jwt = create_session_jwt(user.id, user.username, settings)
    redirect_url = f"{settings.frontend_url.rstrip('/')}/repositories?auth=success"
    response = RedirectResponse(url=redirect_url, status_code=status.HTTP_302_FOUND)
    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=session_jwt,
        httponly=True,
        samesite="lax",
        secure=settings.app_env == "production",
        max_age=60 * 60 * 24 * 7,
    )
    return response


@router.post("/logout")
async def logout(response: Response) -> dict[str, str]:
    """Clear session cookie."""
    response.delete_cookie(key=SESSION_COOKIE_NAME)
    return {"status": "logged_out"}
