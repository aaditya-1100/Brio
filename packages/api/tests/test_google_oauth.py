from unittest.mock import AsyncMock, patch
from urllib.parse import parse_qs, urlparse

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient

from app.config import settings
from app.database import AsyncSessionLocal
from app.main import app
from app.routers.auth import GOOGLE_STATE_COOKIE
from app.services.auth_service import get_user_by_email


@pytest_asyncio.fixture
async def client():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        yield ac


@pytest_asyncio.fixture
async def db_session():
    async with AsyncSessionLocal() as session:
        yield session


def _mock_google_httpx(userinfo: dict):
    class _MockResponse:
        def __init__(self, status_code: int, payload: dict):
            self.status_code = status_code
            self._payload = payload

        def json(self):
            return self._payload

    class _MockAsyncClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, exc_type, exc, tb):
            return False

        async def post(self, url, **kwargs):
            return _MockResponse(200, {"access_token": "mock-google-access-token"})

        async def get(self, url, **kwargs):
            return _MockResponse(200, userinfo)

    return _MockAsyncClient


@pytest.mark.asyncio
async def test_google_oauth_new_user_web_cookies(client, db_session, monkeypatch):
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_ID", "test-client-id")
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_SECRET", "test-client-secret")
    monkeypatch.setattr(settings, "GOOGLE_REDIRECT_URI", "http://localhost:8000/api/auth/google/callback")

    start_res = await client.get("/api/auth/google/start?source=web&next=/dashboard", follow_redirects=False)
    assert start_res.status_code == 302
    location = start_res.headers["location"]
    assert location.startswith("https://accounts.google.com/o/oauth2/v2/auth?")
    state = parse_qs(urlparse(location).query)["state"][0]
    state_cookie = start_res.cookies.get(GOOGLE_STATE_COOKIE)
    assert state_cookie

    userinfo = {
        "sub": "google-sub-123",
        "email": "newgoogle@example.com",
        "email_verified": True,
        "name": "New Google User",
        "picture": "https://example.com/avatar.png",
    }

    with (
        patch("app.routers.auth.httpx.AsyncClient", _mock_google_httpx(userinfo)),
        patch("app.routers.auth.send_welcome_email", new_callable=AsyncMock),
    ):
        cb_res = await client.get(
            f"/api/auth/google/callback?code=auth-code&state={state}",
            cookies={GOOGLE_STATE_COOKIE: state_cookie},
            follow_redirects=False,
        )

    assert cb_res.status_code == 302
    loc = cb_res.headers["location"]
    assert loc.startswith(f"{settings.FRONTEND_URL.rstrip('/')}/auth/google-callback?")
    cb_qs = parse_qs(urlparse(loc).query)
    assert cb_qs["next"] == ["/dashboard"]
    exchange_code = cb_qs["code"][0]

    ex_res = await client.post("/api/auth/google/exchange", json={"code": exchange_code})
    assert ex_res.status_code == 200
    assert ex_res.cookies.get("bugsnap_session")
    assert ex_res.cookies.get("bugsnap_csrf")

    user = await get_user_by_email(db_session, "newgoogle@example.com")
    assert user is not None
    assert user.google_id == "google-sub-123"
    assert user.auth_provider == "google"
    assert user.hashed_password is None


@pytest.mark.asyncio
async def test_google_oauth_links_existing_email_without_clearing_password(client, db_session, monkeypatch):
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_ID", "test-client-id")
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_SECRET", "test-client-secret")
    monkeypatch.setattr(settings, "GOOGLE_REDIRECT_URI", "http://localhost:8000/api/auth/google/callback")

    reg_res = await client.post(
        "/api/auth/register",
        json={
            "email": "existing@example.com",
            "password": "Password123!",
            "full_name": "Existing User",
            "terms_accepted": True,
            "privacy_accepted": True,
            "marketing_opt_in": False,
        },
    )
    assert reg_res.status_code == 201

    start_res = await client.get("/api/auth/google/start?source=web", follow_redirects=False)
    state = parse_qs(urlparse(start_res.headers["location"]).query)["state"][0]
    state_cookie = start_res.cookies.get(GOOGLE_STATE_COOKIE)

    userinfo = {
        "sub": "google-sub-existing",
        "email": "Existing@Example.com",
        "email_verified": True,
        "name": "Existing User",
        "picture": "https://example.com/pic.png",
    }

    with patch("app.routers.auth.httpx.AsyncClient", _mock_google_httpx(userinfo)):
        cb_res = await client.get(
            f"/api/auth/google/callback?code=auth-code&state={state}",
            cookies={GOOGLE_STATE_COOKIE: state_cookie},
            follow_redirects=False,
        )

    assert cb_res.status_code == 302
    user = await get_user_by_email(db_session, "existing@example.com")
    assert user is not None
    assert user.google_id == "google-sub-existing"
    assert user.hashed_password is not None

    # Password login still works
    login_res = await client.post(
        "/api/auth/login",
        json={"email": "existing@example.com", "password": "Password123!"},
    )
    assert login_res.status_code == 200


@pytest.mark.asyncio
async def test_google_only_user_password_login_returns_401(client, db_session, monkeypatch):
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_ID", "test-client-id")
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_SECRET", "test-client-secret")
    monkeypatch.setattr(settings, "GOOGLE_REDIRECT_URI", "http://localhost:8000/api/auth/google/callback")

    start_res = await client.get("/api/auth/google/start?source=web", follow_redirects=False)
    state = parse_qs(urlparse(start_res.headers["location"]).query)["state"][0]
    state_cookie = start_res.cookies.get(GOOGLE_STATE_COOKIE)

    userinfo = {
        "sub": "google-only-sub",
        "email": "googleonly@example.com",
        "email_verified": True,
        "name": "Google Only",
    }
    with (
        patch("app.routers.auth.httpx.AsyncClient", _mock_google_httpx(userinfo)),
        patch("app.routers.auth.send_welcome_email", new_callable=AsyncMock),
    ):
        await client.get(
            f"/api/auth/google/callback?code=auth-code&state={state}",
            cookies={GOOGLE_STATE_COOKIE: state_cookie},
            follow_redirects=False,
        )

    login_res = await client.post(
        "/api/auth/login",
        json={"email": "googleonly@example.com", "password": "AnyPassword123!"},
    )
    assert login_res.status_code == 401
    assert login_res.json()["detail"] == "Invalid email or password"


@pytest.mark.asyncio
async def test_google_oauth_extension_exchange_one_time(client, monkeypatch):
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_ID", "test-client-id")
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_SECRET", "test-client-secret")
    monkeypatch.setattr(settings, "GOOGLE_REDIRECT_URI", "http://localhost:8000/api/auth/google/callback")

    start_res = await client.get("/api/auth/google/start?source=extension", follow_redirects=False)
    state = parse_qs(urlparse(start_res.headers["location"]).query)["state"][0]
    state_cookie = start_res.cookies.get(GOOGLE_STATE_COOKIE)

    userinfo = {
        "sub": "google-ext-sub",
        "email": "extuser@example.com",
        "email_verified": True,
        "name": "Ext User",
    }
    with (
        patch("app.routers.auth.httpx.AsyncClient", _mock_google_httpx(userinfo)),
        patch("app.routers.auth.send_welcome_email", new_callable=AsyncMock),
    ):
        cb_res = await client.get(
            f"/api/auth/google/callback?code=auth-code&state={state}",
            cookies={GOOGLE_STATE_COOKIE: state_cookie},
            follow_redirects=False,
        )

    assert cb_res.status_code == 302
    redirect_loc = cb_res.headers["location"]
    assert "/auth/extension-callback?code=" in redirect_loc
    code = parse_qs(urlparse(redirect_loc).query)["code"][0]

    ex_res = await client.post("/api/auth/google/exchange", json={"code": code})
    assert ex_res.status_code == 200
    assert ex_res.headers.get("cache-control") == "no-store"
    assert ex_res.json()["access_token"]
    assert ex_res.json()["user"]["email"] == "extuser@example.com"

    # Replay must fail
    replay_res = await client.post("/api/auth/google/exchange", json={"code": code})
    assert replay_res.status_code == 400


@pytest.mark.asyncio
async def test_google_oauth_invalid_state_rejected(client, monkeypatch):
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_ID", "test-client-id")
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_SECRET", "test-client-secret")
    monkeypatch.setattr(settings, "GOOGLE_REDIRECT_URI", "http://localhost:8000/api/auth/google/callback")

    cb_res = await client.get(
        "/api/auth/google/callback?code=auth-code&state=invalid-state",
        cookies={GOOGLE_STATE_COOKIE: "wrong-nonce"},
        follow_redirects=False,
    )
    assert cb_res.status_code == 302
    assert "/login?error=" in cb_res.headers["location"]


@pytest.mark.asyncio
async def test_google_oauth_unverified_email_rejected(client, monkeypatch):
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_ID", "test-client-id")
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_SECRET", "test-client-secret")
    monkeypatch.setattr(settings, "GOOGLE_REDIRECT_URI", "http://localhost:8000/api/auth/google/callback")

    start_res = await client.get("/api/auth/google/start?source=web", follow_redirects=False)
    state = parse_qs(urlparse(start_res.headers["location"]).query)["state"][0]
    state_cookie = start_res.cookies.get(GOOGLE_STATE_COOKIE)

    userinfo = {
        "sub": "google-unverified-sub",
        "email": "unverified@example.com",
        "email_verified": False,
        "name": "Unverified",
    }
    with patch("app.routers.auth.httpx.AsyncClient", _mock_google_httpx(userinfo)):
        cb_res = await client.get(
            f"/api/auth/google/callback?code=auth-code&state={state}",
            cookies={GOOGLE_STATE_COOKIE: state_cookie},
            follow_redirects=False,
        )

    assert cb_res.status_code == 302
    assert "/login?error=" in cb_res.headers["location"]
