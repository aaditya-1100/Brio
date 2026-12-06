import uuid
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from httpx import ASGITransport, AsyncClient

from app.config import settings
from app.database import ensure_tables_initialized
from app.main import app
from app.services.email_service import BREVO_SMTP_URL, send_welcome_email


@pytest.mark.asyncio
async def test_send_welcome_email_posts_brevo_payload(monkeypatch):
    monkeypatch.setattr(settings, "EMAIL_PROVIDER", "brevo")
    monkeypatch.setattr(settings, "BREVO_API_KEY", "test-brevo-key")
    monkeypatch.setattr(settings, "EMAIL_FROM", "noreply@bugsnap.dev")
    monkeypatch.setattr(settings, "EMAIL_FROM_NAME", "BugSnap")
    monkeypatch.setattr(settings, "EMAIL_REPLY_TO", "")
    monkeypatch.setattr(settings, "FRONTEND_URL", "https://bugsnap-flow.vercel.app")

    mock_response = MagicMock()
    mock_response.raise_for_status = MagicMock()
    mock_post = AsyncMock(return_value=mock_response)

    mock_client = AsyncMock()
    mock_client.__aenter__.return_value.post = mock_post
    mock_client.__aexit__.return_value = False

    with patch("app.services.email_service.httpx.AsyncClient", return_value=mock_client):
        await send_welcome_email("newuser@example.com", "Alex")

    mock_post.assert_awaited_once()
    call_args = mock_post.call_args
    assert call_args.args[0] == BREVO_SMTP_URL

    payload = call_args.kwargs["json"]
    assert payload["sender"] == {"name": "BugSnap", "email": "noreply@bugsnap.dev"}
    assert payload["to"] == [{"email": "newuser@example.com"}]
    assert payload["subject"] == "Welcome to BugSnap"
    assert "Hi Alex," in payload["htmlContent"]
    assert "https://bugsnap-flow.vercel.app" in payload["htmlContent"]
    assert "https://github.com/aaditya-1100/Bugsnap/issues" in payload["htmlContent"]
    assert "Hi Alex," in payload["textContent"]
    assert "https://bugsnap-flow.vercel.app" in payload["textContent"]
    assert "https://github.com/aaditya-1100/Bugsnap/issues" in payload["textContent"]
    assert "replyTo" not in payload
    mock_response.raise_for_status.assert_called_once()


@pytest.mark.asyncio
async def test_send_welcome_email_escapes_html_and_sets_reply_to(monkeypatch):
    monkeypatch.setattr(settings, "EMAIL_PROVIDER", "brevo")
    monkeypatch.setattr(settings, "BREVO_API_KEY", "test-brevo-key")
    monkeypatch.setattr(settings, "EMAIL_FROM", "noreply@bugsnap.dev")
    monkeypatch.setattr(settings, "EMAIL_FROM_NAME", "BugSnap")
    monkeypatch.setattr(settings, "EMAIL_REPLY_TO", "support@bugsnap.dev")
    monkeypatch.setattr(settings, "FRONTEND_URL", "https://bugsnap-flow.vercel.app")

    mock_response = MagicMock()
    mock_response.raise_for_status = MagicMock()
    mock_post = AsyncMock(return_value=mock_response)

    mock_client = AsyncMock()
    mock_client.__aenter__.return_value.post = mock_post
    mock_client.__aexit__.return_value = False

    with patch("app.services.email_service.httpx.AsyncClient", return_value=mock_client):
        await send_welcome_email("newuser@example.com", "<script>alert(1)</script>")

    payload = mock_post.call_args.kwargs["json"]
    assert payload["replyTo"] == {"email": "support@bugsnap.dev"}
    assert "&lt;script&gt;alert(1)&lt;/script&gt;" in payload["htmlContent"]
    assert "<script>alert(1)</script>" not in payload["htmlContent"]
    assert "<script>alert(1)</script>" in payload["textContent"]


@pytest.mark.asyncio
@pytest.mark.parametrize("missing_field", ["BREVO_API_KEY", "EMAIL_FROM"])
async def test_send_welcome_email_skips_when_unconfigured(monkeypatch, missing_field):
    monkeypatch.setattr(settings, "EMAIL_PROVIDER", "brevo")
    monkeypatch.setattr(settings, "BREVO_API_KEY", "" if missing_field == "BREVO_API_KEY" else "test-key")
    monkeypatch.setattr(settings, "EMAIL_FROM", "" if missing_field == "EMAIL_FROM" else "noreply@bugsnap.dev")

    with patch("app.services.email_service.httpx.AsyncClient") as mock_client_cls:
        await send_welcome_email("newuser@example.com", "Alex")

    mock_client_cls.assert_not_called()


@pytest.mark.asyncio
async def test_register_triggers_welcome_email():
    await ensure_tables_initialized()
    email = f"welcome_test_{uuid.uuid4().hex[:8]}@example.com"
    with patch("app.routers.auth.send_welcome_email", new_callable=AsyncMock) as mock_welcome:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            resp = await client.post(
                "/api/auth/register",
                json={
                    "email": email,
                    "password": "StrongPassword123!",
                    "full_name": "Welcome User",
                    "terms_accepted": True,
                    "privacy_accepted": True,
                },
            )

    assert resp.status_code == 201
    mock_welcome.assert_awaited_once_with(email, "Welcome User")


@pytest.mark.asyncio
async def test_register_succeeds_when_welcome_email_fails():
    await ensure_tables_initialized()
    email = f"welcome_fail_test_{uuid.uuid4().hex[:8]}@example.com"
    with patch(
        "app.routers.auth.send_welcome_email",
        new_callable=AsyncMock,
        side_effect=RuntimeError("Brevo timeout"),
    ) as mock_welcome:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            resp = await client.post(
                "/api/auth/register",
                json={
                    "email": email,
                    "password": "StrongPassword123!",
                    "full_name": "Resilient User",
                    "terms_accepted": True,
                    "privacy_accepted": True,
                },
            )

    assert resp.status_code == 201
    assert resp.json()["user"]["email"] == email
    mock_welcome.assert_awaited_once()


@pytest.mark.asyncio
async def test_login_does_not_trigger_welcome_email():
    await ensure_tables_initialized()
    email = f"welcome_login_test_{uuid.uuid4().hex[:8]}@example.com"
    password = "StrongPassword123!"
    with patch("app.routers.auth.send_welcome_email", new_callable=AsyncMock) as mock_welcome:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            reg_resp = await client.post(
                "/api/auth/register",
                json={
                    "email": email,
                    "password": password,
                    "full_name": "Login User",
                    "terms_accepted": True,
                    "privacy_accepted": True,
                },
            )
            assert reg_resp.status_code == 201
            mock_welcome.reset_mock()

            login_resp = await client.post(
                "/api/auth/login",
                json={"email": email, "password": password},
            )

    assert login_resp.status_code == 200
    mock_welcome.assert_not_called()
