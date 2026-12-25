"""Tests for Phase 02: GitHub OAuth, token encryption, repository explorer, and isolation."""

from unittest.mock import AsyncMock, patch

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.security import (
    create_session_jwt,
    decode_session_jwt,
    decrypt_token,
    encrypt_token,
)
from app.models.repository import Repository
from app.models.user import User
from app.services.repository_service import parse_repository_identifier


def test_token_encryption_roundtrip() -> None:
    settings = Settings(jwt_secret_key="test-secret-key-for-unit-tests")
    raw = "gho_super_secret_token_12345"
    encrypted = encrypt_token(raw, settings)
    assert encrypted != raw
    assert raw not in encrypted
    assert decrypt_token(encrypted, settings) == raw


def test_session_jwt_roundtrip() -> None:
    settings = Settings(jwt_secret_key="test-secret-key-for-unit-tests")
    token = create_session_jwt(user_id=42, username="octocat", settings=settings)
    payload = decode_session_jwt(token, settings)
    assert payload is not None
    assert payload["sub"] == "42"
    assert payload["username"] == "octocat"


def test_parse_repository_identifier() -> None:
    assert parse_repository_identifier("octocat/Hello-World") == ("octocat", "Hello-World")
    assert parse_repository_identifier("https://github.com/octocat/Hello-World.git") == (
        "octocat",
        "Hello-World",
    )


@pytest.mark.asyncio
async def test_auth_status_unauthenticated(async_client: AsyncClient) -> None:
    res = await async_client.get("/api/v1/auth/status")
    assert res.status_code == 200
    data = res.json()
    assert data["authenticated"] is False
    assert data["user"] is None


@pytest.mark.asyncio
async def test_connect_explore_and_delete_public_repository(
    async_client: AsyncClient,
) -> None:
    mock_repo = {
        "id": 12345,
        "name": "CODEATLAS",
        "full_name": "pretheevalphageek-14/CODEATLAS",
        "owner": {"login": "pretheevalphageek-14"},
        "description": "AI-Powered Codebase Intelligence",
        "html_url": "https://github.com/pretheevalphageek-14/CODEATLAS",
        "default_branch": "main",
        "language": "TypeScript",
        "private": False,
        "stargazers_count": 5,
        "forks_count": 1,
        "open_issues_count": 0,
    }
    mock_branches = [
        {"name": "main", "commit": {"sha": "abc123"}, "protected": True},
        {"name": "dev", "commit": {"sha": "def456"}, "protected": False},
    ]
    mock_tree = {
        "truncated": False,
        "tree": [
            {"path": "README.md", "type": "blob", "size": 120, "sha": "sha1"},
            {"path": "backend", "type": "tree", "sha": "sha2"},
            {"path": "backend/app/main.py", "type": "blob", "size": 450, "sha": "sha3"},
        ],
    }
    mock_file = {
        "path": "README.md",
        "size": 14,
        "encoding": "utf-8",
        "content": "# CODEATLAS\n",
    }

    with (
        patch(
            "app.services.github_service.GitHubService.get_repository",
            new=AsyncMock(return_value=mock_repo),
        ),
        patch(
            "app.services.github_service.GitHubService.list_branches",
            new=AsyncMock(return_value=mock_branches),
        ),
        patch(
            "app.services.github_service.GitHubService.get_repository_tree",
            new=AsyncMock(return_value=mock_tree),
        ),
        patch(
            "app.services.github_service.GitHubService.get_file_content",
            new=AsyncMock(return_value=mock_file),
        ),
    ):
        create_res = await async_client.post(
            "/api/v1/repositories",
            json={"repository": "pretheevalphageek-14/CODEATLAS"},
        )
        assert create_res.status_code == 201
        created = create_res.json()
        repo_id = created["id"]
        assert created["full_name"] == "pretheevalphageek-14/CODEATLAS"
        assert created["selected_branch"] == "main"

        branches_res = await async_client.get(f"/api/v1/repositories/{repo_id}/branches")
        assert branches_res.status_code == 200
        assert len(branches_res.json()) == 2

        switch_res = await async_client.patch(
            f"/api/v1/repositories/{repo_id}/branch",
            json={"branch": "dev"},
        )
        assert switch_res.status_code == 200
        assert switch_res.json()["selected_branch"] == "dev"

        tree_res = await async_client.get(f"/api/v1/repositories/{repo_id}/tree")
        assert tree_res.status_code == 200
        assert len(tree_res.json()["entries"]) == 3

        file_res = await async_client.get(
            f"/api/v1/repositories/{repo_id}/file",
            params={"path": "README.md"},
        )
        assert file_res.status_code == 200
        assert file_res.json()["content"] == "# CODEATLAS\n"

        del_res = await async_client.delete(f"/api/v1/repositories/{repo_id}")
        assert del_res.status_code == 204


@pytest.mark.asyncio
async def test_private_repository_isolation(
    async_client: AsyncClient, db_session: AsyncSession
) -> None:
    user_a = User(username="alice")
    user_b = User(username="bob")
    db_session.add_all([user_a, user_b])
    await db_session.flush()

    private_repo = Repository(
        owner_user_id=user_a.id,
        owner="alice",
        name="secret-core",
        full_name="alice/secret-core",
        html_url="https://github.com/alice/secret-core",
        default_branch="main",
        selected_branch="main",
        is_private=True,
    )
    db_session.add(private_repo)
    await db_session.commit()
    await db_session.refresh(private_repo)

    # Unauthenticated access is denied
    anon_res = await async_client.get(f"/api/v1/repositories/{private_repo.id}")
    assert anon_res.status_code == 403

    # User B cannot access User A's private repository
    from app.core.config import get_settings

    bob_jwt = create_session_jwt(user_b.id, user_b.username, get_settings())
    bob_res = await async_client.get(
        f"/api/v1/repositories/{private_repo.id}",
        headers={"Authorization": f"Bearer {bob_jwt}"},
    )
    assert bob_res.status_code == 403

    # User A can access their own private repository
    alice_jwt = create_session_jwt(user_a.id, user_a.username, get_settings())
    alice_res = await async_client.get(
        f"/api/v1/repositories/{private_repo.id}",
        headers={"Authorization": f"Bearer {alice_jwt}"},
    )
    assert alice_res.status_code == 200
    assert alice_res.json()["full_name"] == "alice/secret-core"
