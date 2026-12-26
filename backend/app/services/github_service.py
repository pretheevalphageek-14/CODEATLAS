"""Async GitHub REST & OAuth API client using HTTPX."""

import base64
from typing import Any, Dict, List, Optional
from urllib.parse import urlencode

import httpx
from fastapi import HTTPException, status

from app.core.config import Settings

GITHUB_API_BASE = "https://api.github.com"
GITHUB_OAUTH_AUTHORIZE = "https://github.com/login/oauth/authorize"
GITHUB_OAUTH_TOKEN = "https://github.com/login/oauth/access_token"


class GitHubService:
    """Wrapper around GitHub OAuth and REST APIs. Never logs access tokens."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings

    def build_authorize_url(self, state: str) -> str:
        """Build the GitHub OAuth authorization URL with repo + user email scopes."""
        if not self.settings.github_oauth_configured:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="GitHub OAuth is not configured. Set GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET.",
            )
        params = urlencode(
            {
                "client_id": self.settings.github_client_id,
                "redirect_uri": self.settings.github_redirect_uri,
                "scope": "repo read:user user:email",
                "state": state,
            }
        )
        return f"{GITHUB_OAUTH_AUTHORIZE}?{params}"

    async def exchange_code_for_token(self, code: str) -> Dict[str, Any]:
        """Exchange an OAuth authorization code for a GitHub access token."""
        if not self.settings.github_oauth_configured:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="GitHub OAuth is not configured.",
            )
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.post(
                GITHUB_OAUTH_TOKEN,
                headers={"Accept": "application/json"},
                data={
                    "client_id": self.settings.github_client_id,
                    "client_secret": self.settings.github_client_secret,
                    "code": code,
                    "redirect_uri": self.settings.github_redirect_uri,
                },
            )
        if response.status_code != 200:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Failed to exchange GitHub OAuth code.",
            )
        payload = response.json()
        if "access_token" not in payload:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=payload.get("error_description", "GitHub OAuth authorization failed."),
            )
        return payload

    def _headers(self, access_token: Optional[str] = None) -> Dict[str, str]:
        headers = {
            "Accept": "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28",
            "User-Agent": "CODEATLAS-Platform",
        }
        if access_token:
            headers["Authorization"] = f"Bearer {access_token}"
        return headers

    async def _request(
        self,
        method: str,
        path: str,
        access_token: Optional[str] = None,
        params: Optional[Dict[str, Any]] = None,
    ) -> Any:
        url = f"{GITHUB_API_BASE}{path}"
        async with httpx.AsyncClient(timeout=20.0) as client:
            response = await client.request(
                method=method,
                url=url,
                headers=self._headers(access_token),
                params=params,
            )

        if response.status_code == 401:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="GitHub authentication failed or token expired.",
            )
        if response.status_code == 403:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="GitHub API access forbidden or rate limit exceeded.",
            )
        if response.status_code == 404:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="GitHub repository, branch, or file not found (or requires authentication for private repos).",
            )
        if response.status_code >= 400:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"GitHub API returned unexpected status {response.status_code}.",
            )
        return response.json()

    async def get_authenticated_user(self, access_token: str) -> Dict[str, Any]:
        """Fetch the authenticated GitHub user profile."""
        return await self._request("GET", "/user", access_token=access_token)

    async def list_user_repositories(
        self, access_token: str, page: int = 1, per_page: int = 30
    ) -> List[Dict[str, Any]]:
        """List repositories accessible to the authenticated GitHub user."""
        return await self._request(
            "GET",
            "/user/repos",
            access_token=access_token,
            params={
                "sort": "updated",
                "direction": "desc",
                "page": page,
                "per_page": per_page,
                "affiliation": "owner,collaborator,organization_member",
            },
        )

    async def get_repository(
        self, owner: str, repo: str, access_token: Optional[str] = None
    ) -> Dict[str, Any]:
        """Retrieve repository metadata."""
        return await self._request("GET", f"/repos/{owner}/{repo}", access_token=access_token)

    async def list_branches(
        self, owner: str, repo: str, access_token: Optional[str] = None
    ) -> List[Dict[str, Any]]:
        """List repository branches."""
        return await self._request(
            "GET",
            f"/repos/{owner}/{repo}/branches",
            access_token=access_token,
            params={"per_page": 100},
        )

    async def get_repository_tree(
        self, owner: str, repo: str, branch: str, access_token: Optional[str] = None
    ) -> Dict[str, Any]:
        """Retrieve recursive Git tree for a branch."""
        return await self._request(
            "GET",
            f"/repos/{owner}/{repo}/git/trees/{branch}",
            access_token=access_token,
            params={"recursive": "1"},
        )

    async def get_file_content(
        self,
        owner: str,
        repo: str,
        path: str,
        ref: str,
        access_token: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Retrieve and decode a file's UTF-8 content from GitHub."""
        clean_path = path.lstrip("/")
        data = await self._request(
            "GET",
            f"/repos/{owner}/{repo}/contents/{clean_path}",
            access_token=access_token,
            params={"ref": ref},
        )
        if isinstance(data, list):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Requested path is a directory, not a file.",
            )
        raw_content = data.get("content", "")
        encoding = data.get("encoding", "base64")
        if encoding == "base64" and raw_content:
            try:
                decoded = base64.b64decode(raw_content).decode("utf-8", errors="replace")
            except Exception as exc:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail="Unable to decode file content as UTF-8 text.",
                ) from exc
        else:
            decoded = raw_content

        return {
            "path": data.get("path", clean_path),
            "size": data.get("size", len(decoded)),
            "encoding": "utf-8",
            "content": decoded,
        }

    async def list_commits(
        self,
        owner: str,
        repo: str,
        branch: str,
        access_token: Optional[str] = None,
        limit: int = 15,
    ) -> List[Dict[str, Any]]:
        """List recent commits on a branch."""
        return await self._request(
            "GET",
            f"/repos/{owner}/{repo}/commits",
            access_token=access_token,
            params={"sha": branch, "per_page": limit},
        )

    async def get_languages(
        self, owner: str, repo: str, access_token: Optional[str] = None
    ) -> Dict[str, int]:
        """Retrieve programming language byte breakdown."""
        return await self._request(
            "GET", f"/repos/{owner}/{repo}/languages", access_token=access_token
        )

    async def list_pull_requests(
        self,
        owner: str,
        repo: str,
        state: str = "open",
        access_token: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        """List pull requests for a repository."""
        return await self._request(
            "GET",
            f"/repos/{owner}/{repo}/pulls",
            access_token=access_token,
            params={"state": state, "per_page": 20},
        )

    async def get_pull_request(
        self, owner: str, repo: str, pr_number: int, access_token: Optional[str] = None
    ) -> Dict[str, Any]:
        """Fetch pull request metadata."""
        return await self._request(
            "GET", f"/repos/{owner}/{repo}/pulls/{pr_number}", access_token=access_token
        )

    async def list_pull_request_files(
        self, owner: str, repo: str, pr_number: int, access_token: Optional[str] = None
    ) -> List[Dict[str, Any]]:
        """Fetch changed files and patches for a pull request."""
        return await self._request(
            "GET",
            f"/repos/{owner}/{repo}/pulls/{pr_number}/files",
            access_token=access_token,
            params={"per_page": 100},
        )
