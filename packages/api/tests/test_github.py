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


@pytest.mark.asyncio
async def test_shared_report_poster_redirects_with_no_store(monkeypatch):
    from httpx import ASGITransport, AsyncClient
    from app.database import AsyncSessionLocal
    from app.main import app
    from app.models.project import Project
    from app.models.report import Report

    token = f"valid-poster-token-{uuid4().hex[:8]}"
    async with AsyncSessionLocal() as db:
        user = User(email=f"poster_{uuid4().hex[:6]}@example.com", hashed_password="x", full_name="Poster Owner")
        db.add(user)
        await db.flush()

        ws = Workspace(name="Poster WS", slug=f"poster-ws-{uuid4().hex[:6]}", owner_id=user.id)
        db.add(ws)
        await db.flush()

        proj = Project(workspace_id=ws.id, name="Poster Proj")
        db.add(proj)
        await db.flush()

        report = Report(
            project_id=proj.id,
            workspace_id=ws.id,
            title="Video Bug",
            media_type="video",
            poster_url="recordings/ws/poster.jpg",
            share_token=token,
        )
        db.add(report)
        await db.commit()

    async def fake_resolve(path, expires_in=300):
        assert path == "recordings/ws/poster.jpg"
        assert expires_in == 300
        return "https://supabase.example/storage/v1/object/sign/bugsnap-recordings/poster.jpg?token=abc"

    monkeypatch.setattr("app.routers.reports.resolve_recording_media_url", fake_resolve)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        resp = await client.get(f"/api/share/{token}/poster", follow_redirects=False)

    assert resp.status_code == 302
    assert resp.headers["location"] == "https://supabase.example/storage/v1/object/sign/bugsnap-recordings/poster.jpg?token=abc"
    assert resp.headers["cache-control"] == "no-store"


@pytest.mark.asyncio
async def test_shared_report_poster_404_when_missing_or_no_poster():
    from httpx import ASGITransport, AsyncClient
    from app.database import AsyncSessionLocal
    from app.main import app
    from app.models.project import Project
    from app.models.report import Report

    token = f"no-poster-token-{uuid4().hex[:8]}"
    async with AsyncSessionLocal() as db:
        user = User(email=f"noposter_{uuid4().hex[:6]}@example.com", hashed_password="x", full_name="No Poster")
        db.add(user)
        await db.flush()

        ws = Workspace(name="NoPoster WS", slug=f"noposter-ws-{uuid4().hex[:6]}", owner_id=user.id)
        db.add(ws)
        await db.flush()

        proj = Project(workspace_id=ws.id, name="NoPoster Proj")
        db.add(proj)
        await db.flush()

        report = Report(
            project_id=proj.id,
            workspace_id=ws.id,
            title="No Poster Bug",
            media_type="video",
            poster_url=None,
            share_token=token,
        )
        db.add(report)
        await db.commit()

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        resp_missing = await client.get(f"/api/share/nonexistent-{uuid4().hex[:8]}/poster", follow_redirects=False)
        resp_no_poster = await client.get(f"/api/share/{token}/poster", follow_redirects=False)

    assert resp_missing.status_code == 404
    assert resp_no_poster.status_code == 404


@pytest.mark.asyncio
async def test_github_issue_embeds_permanent_poster_route(monkeypatch):
    from httpx import ASGITransport, AsyncClient
    from app.database import AsyncSessionLocal
    from app.main import app
    from app.models.project import Project
    from app.models.report import Report
    from app.services.auth_service import create_access_token

    share_tok = f"gh-share-{uuid4().hex[:8]}"
    async with AsyncSessionLocal() as db:
        user_email = f"gh_poster_{uuid4().hex[:6]}@example.com"
        user = User(email=user_email, hashed_password="x", full_name="GH Poster")
        db.add(user)
        await db.flush()

        ws = Workspace(name="GH Poster WS", slug=f"gh-poster-ws-{uuid4().hex[:6]}", owner_id=user.id)
        db.add(ws)
        await db.flush()

        db.add(WorkspaceMember(workspace_id=ws.id, user_id=user.id, role="owner"))
        proj = Project(workspace_id=ws.id, name="GH Poster Proj")
        db.add(proj)
        await db.flush()

        db.add(
            GitHubConnection(
                workspace_id=ws.id,
                user_id=user.id,
                github_user_id="999",
                github_username="ghposter",
                access_token=encrypt_token("gho_secret_token"),
            )
        )

        report = Report(
            project_id=proj.id,
            workspace_id=ws.id,
            title="Video Issue",
            description="Crash on click",
            media_type="video",
            duration_ms=12000,
            poster_url="recordings/ws/poster.jpg",
            share_token=share_tok,
        )
        db.add(report)
        await db.commit()
        ws_id, report_id, user_id = ws.id, report.id, user.id

    captured_payload = {}

    async def fake_create_github_issue(access_token, repo_full_name, title, body, labels=None):
        captured_payload["body"] = body
        return {"number": 42, "html_url": "https://github.com/org/repo/issues/42"}

    monkeypatch.setattr("app.routers.github.create_github_issue", fake_create_github_issue)
    monkeypatch.setattr("app.routers.github.settings.BACKEND_URL", "https://api.bugsnap.test")

    jwt_token = create_access_token(str(user_id), user_email)
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        resp = await client.post(
            f"/api/workspaces/{ws_id}/reports/{report_id}/github/export",
            json={"repo_full_name": "org/repo"},
            headers={"Authorization": f"Bearer {jwt_token}"},
        )
    assert resp.status_code == 200
    assert f"https://api.bugsnap.test/api/share/{share_tok}/poster" in captured_payload["body"]
    assert "supabase" not in captured_payload["body"]
