import hashlib
import uuid
from datetime import datetime, timedelta, timezone

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select

from app.database import AsyncSessionLocal, ensure_tables_initialized
from app.main import app
from app.models.password_reset_token import PasswordResetToken


@pytest.mark.asyncio
async def test_forgot_password_neutral_response_for_unknown_and_existing_email(monkeypatch):
    await ensure_tables_initialized()
    sent_emails: list[tuple[str, str]] = []

    async def fake_send(to_email: str, reset_url: str) -> None:
        sent_emails.append((to_email, reset_url))

    monkeypatch.setattr("app.routers.auth.send_password_reset_email", fake_send)

    email = f"reset_neutral_{uuid.uuid4().hex[:8]}@example.com"
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        # Unknown email -> 200 neutral
        r_unknown = await client.post("/api/auth/forgot-password", json={"email": "nobody_here@example.com"})
        assert r_unknown.status_code == 200
        assert "If an account with that email exists" in r_unknown.json()["message"]
        assert len(sent_emails) == 0

        # Register user
        r_reg = await client.post(
            "/api/auth/register",
            json={
                "email": email,
                "password": "OldPassword123!",
                "terms_accepted": True,
                "privacy_accepted": True,
            },
        )
        assert r_reg.status_code == 201

        # Existing email -> same 200 neutral + email sent
        r_known = await client.post("/api/auth/forgot-password", json={"email": email.upper()})
        assert r_known.status_code == 200
        assert r_known.json() == r_unknown.json()
        assert len(sent_emails) == 1
        assert sent_emails[0][0] == email
        assert "/reset-password?token=" in sent_emails[0][1]


@pytest.mark.asyncio
async def test_reset_password_valid_single_use_and_session_revocation(monkeypatch):
    await ensure_tables_initialized()
    captured_urls: list[str] = []

    async def fake_send(to_email: str, reset_url: str) -> None:
        captured_urls.append(reset_url)

    monkeypatch.setattr("app.routers.auth.send_password_reset_email", fake_send)

    email = f"reset_flow_{uuid.uuid4().hex[:8]}@example.com"
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        r_reg = await client.post(
            "/api/auth/register",
            json={
                "email": email,
                "password": "OldPassword123!",
                "terms_accepted": True,
                "privacy_accepted": True,
            },
        )
        assert r_reg.status_code == 201
        old_token = r_reg.json()["access_token"]

        # Verify old session works before reset
        r_me_before = await client.get("/api/auth/me", headers={"Authorization": f"Bearer {old_token}"})
        assert r_me_before.status_code == 200

        # Request reset
        r_forgot = await client.post("/api/auth/forgot-password", json={"email": email})
        assert r_forgot.status_code == 200
        raw_token = captured_urls[0].split("token=")[1]

        # Valid reset
        r_reset = await client.post(
            "/api/auth/reset-password",
            json={"token": raw_token, "new_password": "NewPassword456!"},
        )
        assert r_reset.status_code == 200

        # Old session must be revoked
        r_me_after = await client.get("/api/auth/me", headers={"Authorization": f"Bearer {old_token}"})
        assert r_me_after.status_code == 401

        # Single-use: reusing same token must fail with 400
        r_reuse = await client.post(
            "/api/auth/reset-password",
            json={"token": raw_token, "new_password": "AnotherPassword789!"},
        )
        assert r_reuse.status_code == 400

        # Login with new password succeeds
        r_login = await client.post(
            "/api/auth/login",
            json={"email": email, "password": "NewPassword456!"},
        )
        assert r_login.status_code == 200


@pytest.mark.asyncio
async def test_reset_password_rejects_expired_token(monkeypatch):
    await ensure_tables_initialized()
    captured_urls: list[str] = []

    async def fake_send(to_email: str, reset_url: str) -> None:
        captured_urls.append(reset_url)

    monkeypatch.setattr("app.routers.auth.send_password_reset_email", fake_send)

    email = f"reset_expired_{uuid.uuid4().hex[:8]}@example.com"
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        r_reg = await client.post(
            "/api/auth/register",
            json={
                "email": email,
                "password": "OldPassword123!",
                "terms_accepted": True,
                "privacy_accepted": True,
            },
        )
        assert r_reg.status_code == 201

        await client.post("/api/auth/forgot-password", json={"email": email})
        raw_token = captured_urls[0].split("token=")[1]
        token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()

        # Force-expire token in DB
        async with AsyncSessionLocal() as db:
            res = await db.execute(
                select(PasswordResetToken).where(PasswordResetToken.token_hash == token_hash)
            )
            record = res.scalar_one()
            record.expires_at = datetime.now(timezone.utc) - timedelta(minutes=1)
            await db.commit()

        r_reset = await client.post(
            "/api/auth/reset-password",
            json={"token": raw_token, "new_password": "NewPassword456!"},
        )
        assert r_reset.status_code == 400
