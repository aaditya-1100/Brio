from unittest.mock import AsyncMock, MagicMock, patch
from uuid import uuid4

import pytest
from fastapi import HTTPException
from sqlalchemy import select

from app.models.github_connection import GitHubConnection
from app.models.user import User
from app.models.workspace import Workspace, WorkspaceMember
from app.routers.github import GitHubCallbackRequest, github_callback
from app.services.crypto_service import decrypt_token, encrypt_token
from app.services.github_service import list_github_repos, sign_oauth_state


def _mock_httpx_response(status_code: int, json_data: dict | list, text: str = "") -> MagicMock:
    resp = MagicMock()
    resp.status_code = status_code
    resp.json.return_value = json_data
    resp.text = text
    return resp


@pytest.mark.asyncio
async def test_list_github_repos_200_success() -> None:
    mock_resp = _mock_httpx_response(
        200,
        [{"id": 1, "full_name": "acme/web", "private": False, "html_url": "https://github.com/acme/web"}],
    )
    mock_client = AsyncMock()
    mock_client.get.return_value = mock_resp
    mock_client.__aenter__.return_value = mock_client

    with patch("app.services.github_service.httpx.AsyncClient", return_value=mock_client):
        repos = await list_github_repos("gho_valid_token")

    assert repos == [
        {"id": 1, "full_name": "acme/web", "private": False, "html_url": "https://github.com/acme/web"}
    ]
    _, kwargs = mock_client.get.call_args
    assert kwargs["headers"]["Authorization"] == "Bearer gho_valid_token"
    assert kwargs["headers"]["Accept"] == "application/vnd.github+json"
    assert kwargs["headers"]["X-GitHub-Api-Version"] == "2022-11-28"


@pytest.mark.asyncio
async def test_list_github_repos_401_expired_token() -> None:
    mock_resp = _mock_httpx_response(401, {"message": "Bad credentials"}, text='{"message":"Bad credentials"}')
    mock_client = AsyncMock()
    mock_client.get.return_value = mock_resp
    mock_client.__aenter__.return_value = mock_client

    with patch("app.services.github_service.httpx.AsyncClient", return_value=mock_client):
        with pytest.raises(HTTPException) as exc_info:
            await list_github_repos("gho_expired")

    assert exc_info.value.status_code == 401
    assert exc_info.value.detail == "GitHub token expired or invalid. Reconnect GitHub."


@pytest.mark.asyncio
async def test_list_github_repos_403_passthrough() -> None:
    mock_resp = _mock_httpx_response(
        403,
        {"message": "API rate limit exceeded for user"},
        text='{"message":"API rate limit exceeded for user"}',
    )
    mock_client = AsyncMock()
    mock_client.get.return_value = mock_resp
    mock_client.__aenter__.return_value = mock_client

    with patch("app.services.github_service.httpx.AsyncClient", return_value=mock_client):
        with pytest.raises(HTTPException) as exc_info:
            await list_github_repos("gho_limited")

    assert exc_info.value.status_code == 403
    assert exc_info.value.detail == "API rate limit exceeded for user"


@pytest.mark.asyncio
async def test_oauth_reconnect_overwrites_existing_token() -> None:
    user = User(id=uuid4(), email="gh-reconnect@example.com")
    ws_id = uuid4()
    member = WorkspaceMember(workspace_id=ws_id, user_id=user.id, role="admin")
    old_conn = GitHubConnection(
        workspace_id=ws_id,
        user_id=user.id,
        github_user_id="100",
        github_username="old-user",
        access_token=encrypt_token("gho_old_expired_token"),
        token_type="bearer",
        scope="repo",
    )

    member_res = MagicMock()
    member_res.scalar_one_or_none.return_value = member
    conn_res = MagicMock()
    conn_res.scalars.return_value.first.return_value = old_conn

    db = AsyncMock()
    db.execute.side_effect = [member_res, conn_res]
    db.add = MagicMock()

    state = sign_oauth_state(ws_id, user.id)
    body = GitHubCallbackRequest(code="new_code", state=state, workspace_id=ws_id)

    with (
        patch(
            "app.routers.github.exchange_code_for_token",
            new=AsyncMock(return_value={"access_token": "gho_fresh_token", "token_type": "bearer", "scope": "repo read:user"}),
        ),
        patch(
            "app.routers.github.fetch_github_user",
            new=AsyncMock(return_value={"id": 200, "login": "new-user"}),
        ),
    ):
        result = await github_callback(body=body, current_user=user, db=db)

    assert result == {"connected": True, "github_username": "new-user", "workspace_id": str(ws_id)}
    db.add.assert_not_called()
    assert old_conn.github_username == "new-user"
    assert decrypt_token(old_conn.access_token) == "gho_fresh_token"
