import io
import json
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import AsyncMock, MagicMock, patch
from urllib.parse import parse_qs, urlparse
from uuid import UUID

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from PIL import Image
from sqlalchemy import select

from app.config import Settings, settings
from app.database import AsyncSessionLocal, Base, engine
from app.main import _build_extension_origin_regex, app
from app.middleware.rate_limit import (
    ai_limiter,
    auth_limiter,
    comment_limiter,
    github_limiter,
    report_limiter,
    share_limiter,
    upload_limiter,
)
from app.models.report import Report, ReportAttachment
from app.models.revoked_token import RevokedToken
from app.services.ai_service import GeminiProvider, ReportContext, StructuredReport
from app.services.crypto_service import decrypt_token, encrypt_token
from app.services.sanitization import sanitize_console_errors, sanitize_url, scrub_secrets
from app.services.storage_service import LOCAL_UPLOAD_DIR, sign_local_attachment_token
from tests.conftest import assert_sqlite_test_engine


@pytest_asyncio.fixture(autouse=True)
async def setup_db():
    for limiter in (
        auth_limiter,
        ai_limiter,
        share_limiter,
        upload_limiter,
        comment_limiter,
        report_limiter,
        github_limiter,
    ):
        limiter._hits.clear()
    assert_sqlite_test_engine(engine)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
        await conn.run_sync(Base.metadata.create_all)
    yield
    assert_sqlite_test_engine(engine)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)


def _make_png_bytes() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (4, 4), color="green").save(buf, format="PNG")
    return buf.getvalue()


def _make_jpeg_with_exif() -> bytes:
    buf = io.BytesIO()
    img = Image.new("RGB", (4, 4), color="red")
    exif = Image.Exif()
    exif[0x010E] = "SecretCameraOwner"  # ImageDescription
    img.save(buf, format="JPEG", exif=exif.tobytes())
    return buf.getvalue()


# 1. Cross-tenant two-account / two-workspace isolation
@pytest.mark.asyncio
async def test_01_cross_tenant_two_accounts_isolation():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        u1 = await client.post("/api/auth/register", json={"email": "u1@sec.dev", "password": "password123", "terms_accepted": True, "privacy_accepted": True})
        u2 = await client.post("/api/auth/register", json={"email": "u2@sec.dev", "password": "password123", "terms_accepted": True, "privacy_accepted": True})
        h1 = {"Authorization": f"Bearer {u1.json()['access_token']}"}
        h2 = {"Authorization": f"Bearer {u2.json()['access_token']}"}

        ws1 = (await client.post("/api/workspaces", json={"name": "WS One"}, headers=h1)).json()
        ws2 = (await client.post("/api/workspaces", json={"name": "WS Two"}, headers=h2)).json()

        proj1 = (await client.post(f"/api/workspaces/{ws1['id']}/projects", json={"name": "P1"}, headers=h1)).json()
        rep1 = (
            await client.post(
                f"/api/workspaces/{ws1['id']}/reports",
                json={"project_id": proj1["id"], "title": "Tenant1 Bug"},
                headers=h1,
            )
        ).json()

        # User 2 cannot access Workspace 1 resources
        assert (await client.get(f"/api/workspaces/{ws1['id']}", headers=h2)).status_code == 403
        assert (await client.get(f"/api/workspaces/{ws1['id']}/reports/{rep1['id']}", headers=h2)).status_code == 403
        assert (await client.patch(f"/api/workspaces/{ws1['id']}/reports/{rep1['id']}", json={"title": "Hacked"}, headers=h2)).status_code == 403
        assert (await client.delete(f"/api/workspaces/{ws1['id']}/reports/{rep1['id']}", headers=h2)).status_code == 403
        assert (await client.delete(f"/api/workspaces/{ws1['id']}", headers=h2)).status_code == 403
        # User 2 can still access own workspace
        assert (await client.get(f"/api/workspaces/{ws2['id']}", headers=h2)).status_code == 200


# 2. Signed URL generation, membership check, and expiry
@pytest.mark.asyncio
async def test_02_signed_url_generation_and_expiry(monkeypatch):
    monkeypatch.setattr("app.services.storage_service.settings.SUPABASE_URL", "")
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        u1 = await client.post("/api/auth/register", json={"email": "sig1@sec.dev", "password": "password123", "terms_accepted": True, "privacy_accepted": True})
        h1 = {"Authorization": f"Bearer {u1.json()['access_token']}"}
        ws = (await client.post("/api/workspaces", json={"name": "Sig WS"}, headers=h1)).json()
        proj = (await client.post(f"/api/workspaces/{ws['id']}/projects", json={"name": "Sig App"}, headers=h1)).json()
        rep = (await client.post(f"/api/workspaces/{ws['id']}/reports", json={"project_id": proj["id"], "title": "Sig Bug"}, headers=h1)).json()

        up = await client.post(
            f"/api/workspaces/{ws['id']}/reports/{rep['id']}/attachments",
            files={"file": ("shot.png", _make_png_bytes(), "image/png")},
            headers=h1,
        )
        assert up.status_code == 201
        data = up.json()
        assert not data["file_path"].startswith("http")
        assert data["signed_url"].startswith("/api/attachments/signed/")

        # Valid signed URL serves image with no-store cache header
        ok = await client.get(data["signed_url"])
        assert ok.status_code == 200
        assert "no-store" in ok.headers.get("cache-control", "")

        # Tampered signed URL rejected
        assert (await client.get(data["signed_url"] + "tamper")).status_code == 403

        # Expired signed URL rejected
        expired_tok = sign_local_attachment_token(data["file_path"], expires_in=-10)
        with patch("app.services.storage_service.time.time", return_value=time.time() + 100):
            assert (await client.get(f"/api/attachments/signed/{expired_tok}")).status_code == 403


# 3. Magic bytes validation, Pillow EXIF stripping, and filename sanitization
@pytest.mark.asyncio
async def test_03_magic_bytes_exif_stripping_and_filename_sanitization(monkeypatch):
    monkeypatch.setattr("app.services.storage_service.settings.SUPABASE_URL", "")
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        u = await client.post("/api/auth/register", json={"email": "img@sec.dev", "password": "password123", "terms_accepted": True, "privacy_accepted": True})
        h = {"Authorization": f"Bearer {u.json()['access_token']}"}
        ws = (await client.post("/api/workspaces", json={"name": "Img WS"}, headers=h)).json()
        proj = (await client.post(f"/api/workspaces/{ws['id']}/projects", json={"name": "Img App"}, headers=h)).json()
        rep = (await client.post(f"/api/workspaces/{ws['id']}/reports", json={"project_id": proj["id"], "title": "Img Bug"}, headers=h)).json()

        # Spoofed PNG magic bytes rejected
        spoof = await client.post(
            f"/api/workspaces/{ws['id']}/reports/{rep['id']}/attachments",
            files={"file": ("evil.png", b"<script>alert(1)</script>", "image/png")},
            headers=h,
        )
        assert spoof.status_code == 400

        # JPEG with EXIF uploaded -> EXIF stripped and filename sanitized
        jpeg_res = await client.post(
            f"/api/workspaces/{ws['id']}/reports/{rep['id']}/attachments",
            files={"file": ("../../etc/passwd\x00shot.jpg", _make_jpeg_with_exif(), "image/jpeg")},
            headers=h,
        )
        assert jpeg_res.status_code == 201
        att = jpeg_res.json()
        assert ".." not in att["file_name"]
        assert "/" not in att["file_name"]

        served = await client.get(att["signed_url"])
        assert served.status_code == 200
        with Image.open(io.BytesIO(served.content)) as cleaned:
            assert len(cleaned.getexif()) == 0


# 4. Public report sharing minimization & security headers
@pytest.mark.asyncio
async def test_04_public_share_minimization_and_headers(monkeypatch):
    monkeypatch.setattr("app.services.storage_service.settings.SUPABASE_URL", "")
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        u = await client.post("/api/auth/register", json={"email": "share@sec.dev", "password": "password123", "terms_accepted": True, "privacy_accepted": True})
        h = {"Authorization": f"Bearer {u.json()['access_token']}"}
        ws = (await client.post("/api/workspaces", json={"name": "Share WS"}, headers=h)).json()
        proj = (await client.post(f"/api/workspaces/{ws['id']}/projects", json={"name": "Share App"}, headers=h)).json()
        rep = (
            await client.post(
                f"/api/workspaces/{ws['id']}/reports",
                json={
                    "project_id": proj["id"],
                    "title": "Public Bug",
                    "description": "Button broken",
                    "page_url": "https://internal.corp/admin?secret=123",
                    "browser_info": {"userAgent": "SecretUA"},
                    "viewport_info": {"width": 1440},
                    "console_errors": [{"message": "Secret stack trace"}],
                },
                headers=h,
            )
        ).json()
        up = await client.post(
            f"/api/workspaces/{ws['id']}/reports/{rep['id']}/attachments",
            files={"file": ("shot.png", _make_png_bytes(), "image/png")},
            headers=h,
        )
        assert up.status_code == 201

        share_res = await client.post(f"/api/workspaces/{ws['id']}/reports/{rep['id']}/share", headers=h)
        assert share_res.status_code == 200
        share_token = share_res.json()["share_token"]
        assert len(share_token) >= 32

        pub = await client.get(f"/api/share/{share_token}")
        assert pub.status_code == 200
        assert pub.headers.get("cache-control") == "no-store"
        assert pub.headers.get("x-robots-tag") == "noindex, nofollow"
        body = pub.json()
        assert set(body.keys()) == {
            "title",
            "description",
            "observed_behavior",
            "expected_behavior",
            "reproduction_steps",
            "severity",
            "status",
            "created_at",
            "attachments",
            "media_type",
            "duration_ms",
            "poster_url",
            "video_url",
            "telemetry",
            "page_url",
            "browser_info",
            "viewport_info",
        }
        assert body["media_type"] == "screenshot"
        assert body["page_url"] is None
        assert body["telemetry"] is None
        assert body["video_url"] is None
        assert body["poster_url"] is None
        assert body["duration_ms"] is None
        assert body["browser_info"] == {}
        assert body["viewport_info"] == {}
        assert "reporter_id" not in body
        assert "workspace_id" not in body
        assert "console_errors" not in body
        assert len(body["attachments"]) == 1
        assert set(body["attachments"][0].keys()) == {"id", "file_type", "signed_url"}


# 5. Share token revocation & expiration
@pytest.mark.asyncio
async def test_05_share_revocation_and_expiration():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        u = await client.post("/api/auth/register", json={"email": "rev@sec.dev", "password": "password123", "terms_accepted": True, "privacy_accepted": True})
        h = {"Authorization": f"Bearer {u.json()['access_token']}"}
        ws = (await client.post("/api/workspaces", json={"name": "Rev WS"}, headers=h)).json()
        proj = (await client.post(f"/api/workspaces/{ws['id']}/projects", json={"name": "Rev App"}, headers=h)).json()
        rep = (await client.post(f"/api/workspaces/{ws['id']}/reports", json={"project_id": proj["id"], "title": "Rev Bug"}, headers=h)).json()

        # Non-existent token -> 404
        assert (await client.get("/api/share/does-not-exist")).status_code == 404

        # Generate and revoke -> 410
        s1 = (await client.post(f"/api/workspaces/{ws['id']}/reports/{rep['id']}/share", headers=h)).json()
        tok1 = s1["share_token"]
        assert (await client.get(f"/api/share/{tok1}")).status_code == 200

        del_res = await client.delete(f"/api/workspaces/{ws['id']}/reports/{rep['id']}/share", headers=h)
        assert del_res.status_code == 204
        assert (await client.get(f"/api/share/{tok1}")).status_code == 410

        # Regenerate clears revocation
        s2 = (await client.post(f"/api/workspaces/{ws['id']}/reports/{rep['id']}/share", json={"expires_in_hours": 24}, headers=h)).json()
        tok2 = s2["share_token"]
        assert tok2 != tok1
        assert (await client.get(f"/api/share/{tok2}")).status_code == 200

        # Force expire in DB -> 410
        async with AsyncSessionLocal() as db:
            row = (await db.execute(select(Report).where(Report.id == UUID(rep["id"])))).scalar_one()
            row.share_expires_at = datetime.now(timezone.utc) - timedelta(minutes=5)
            await db.commit()
        assert (await client.get(f"/api/share/{tok2}")).status_code == 410


# 6. HttpOnly cookie + CSRF + Origin enforcement (while Bearer works)
@pytest.mark.asyncio
async def test_06_cookie_csrf_and_origin_validation():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://localhost:3000") as client:
        reg = await client.post("/api/auth/register", json={"email": "csrf@sec.dev", "password": "password123", "terms_accepted": True, "privacy_accepted": True})
        assert reg.status_code == 201
        assert "bugsnap_session" in client.cookies
        assert "bugsnap_csrf" in client.cookies
        csrf_val = client.cookies["bugsnap_csrf"]

        # Cookie GET works
        assert (await client.get("/api/auth/me")).status_code == 200

        # Cookie POST without CSRF header fails (403)
        no_csrf = await client.post(
            "/api/workspaces",
            json={"name": "No CSRF"},
            headers={"Origin": "http://localhost:3000"},
        )
        assert no_csrf.status_code == 403

        # Cookie POST with bad Origin fails (403)
        bad_origin = await client.post(
            "/api/workspaces",
            json={"name": "Bad Origin"},
            headers={"X-CSRF-Token": csrf_val, "Origin": "https://evil.example.com"},
        )
        assert bad_origin.status_code == 403

        # Cookie POST with valid CSRF + Origin succeeds
        good_cookie = await client.post(
            "/api/workspaces",
            json={"name": "Good Cookie WS"},
            headers={"X-CSRF-Token": csrf_val, "Origin": "http://localhost:3000"},
        )
        assert good_cookie.status_code == 201


# 7. JWT jti revocation on logout
@pytest.mark.asyncio
async def test_07_jwt_jti_revocation_on_logout():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        reg = await client.post("/api/auth/register", json={"email": "logout@sec.dev", "password": "password123", "terms_accepted": True, "privacy_accepted": True})
        token = reg.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        assert (await client.get("/api/auth/me", headers=headers)).status_code == 200
        out = await client.post("/api/auth/logout", headers=headers)
        assert out.status_code == 200

        async with AsyncSessionLocal() as db:
            revoked = (await db.execute(select(RevokedToken))).scalars().all()
            assert len(revoked) == 1

        # Reusing revoked token fails
        assert (await client.get("/api/auth/me", headers=headers)).status_code == 401


# 8. Crypto key separation & InvalidToken raises instead of returning plaintext
def test_08_crypto_key_separation_and_invalid_token_raises(monkeypatch):
    monkeypatch.setattr("app.services.crypto_service.settings.ENCRYPTION_KEY", "custom-encryption-key-1234567890")
    monkeypatch.setattr("app.services.crypto_service.settings.SECRET_KEY", "different-jwt-secret-key-1234567890")
    ct = encrypt_token("gho_secret_oauth_token")
    assert ct != "gho_secret_oauth_token"
    assert decrypt_token(ct) == "gho_secret_oauth_token"

    with pytest.raises(ValueError):
        decrypt_token("not-a-valid-fernet-token")


# 9. Workspace owner cannot be removed by another admin
@pytest.mark.asyncio
async def test_09_cannot_remove_workspace_owner():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        owner = await client.post("/api/auth/register", json={"email": "own@sec.dev", "password": "password123", "terms_accepted": True, "privacy_accepted": True})
        admin2 = await client.post("/api/auth/register", json={"email": "adm@sec.dev", "password": "password123", "terms_accepted": True, "privacy_accepted": True})
        h_own = {"Authorization": f"Bearer {owner.json()['access_token']}"}
        h_adm = {"Authorization": f"Bearer {admin2.json()['access_token']}"}

        ws = (await client.post("/api/workspaces", json={"name": "Owner WS"}, headers=h_own)).json()
        await client.post(
            f"/api/workspaces/{ws['id']}/members",
            json={"email": "adm@sec.dev", "role": "admin"},
            headers=h_own,
        )

        res = await client.delete(
            f"/api/workspaces/{ws['id']}/members/{owner.json()['user']['id']}",
            headers=h_adm,
        )
        assert res.status_code == 400


# 10. GitHub OAuth requires workspace admin, signed state, and never exposes token
@pytest.mark.asyncio
async def test_10_github_admin_only_and_no_unsigned_fallback(monkeypatch):
    monkeypatch.setattr("app.services.github_service.settings.GITHUB_CLIENT_ID", "gh-cid")
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        owner = await client.post("/api/auth/register", json={"email": "ghown@sec.dev", "password": "password123", "terms_accepted": True, "privacy_accepted": True})
        member = await client.post("/api/auth/register", json={"email": "ghmem@sec.dev", "password": "password123", "terms_accepted": True, "privacy_accepted": True})
        h_own = {"Authorization": f"Bearer {owner.json()['access_token']}"}
        h_mem = {"Authorization": f"Bearer {member.json()['access_token']}"}

        ws = (await client.post("/api/workspaces", json={"name": "GH Admin WS"}, headers=h_own)).json()
        await client.post(
            f"/api/workspaces/{ws['id']}/members",
            json={"email": "ghmem@sec.dev", "role": "member"},
            headers=h_own,
        )

        # Non-admin member blocked from auth-url
        assert (await client.get(f"/api/github/auth-url?workspace_id={ws['id']}", headers=h_mem)).status_code == 403

        # Unsigned callback without state rejected
        assert (
            await client.post("/api/github/callback", json={"workspace_id": ws["id"], "code": "abc"}, headers=h_own)
        ).status_code == 422

        # Admin connects
        auth_url = (await client.get(f"/api/github/auth-url?workspace_id={ws['id']}", headers=h_own)).json()["url"]
        state = parse_qs(urlparse(auth_url).query)["state"][0]
        with patch("app.routers.github.exchange_code_for_token", return_value={"access_token": "gho_hidden", "token_type": "bearer", "scope": "repo"}), \
             patch("app.routers.github.fetch_github_user", return_value={"id": 7, "login": "octocat"}):
            cb = await client.post("/api/github/callback", json={"state": state, "code": "abc"}, headers=h_own)
            assert cb.status_code == 200

        conns = (await client.get(f"/api/github/connections?workspace_id={ws['id']}", headers=h_own)).json()
        assert len(conns) == 1
        assert "access_token" not in conns[0]

        # Non-admin cannot delete connection; admin can
        conn_id = conns[0]["id"]
        assert (await client.delete(f"/api/github/connections/{conn_id}?workspace_id={ws['id']}", headers=h_mem)).status_code == 403
        assert (await client.delete(f"/api/github/connections/{conn_id}?workspace_id={ws['id']}", headers=h_own)).status_code == 204
        assert (await client.delete(f"/api/github/connections/{conn_id}?workspace_id={ws['id']}", headers=h_own)).status_code == 204


# 11. Idempotent deletion endpoints + storage cleanup + account deletion
@pytest.mark.asyncio
async def test_11_idempotent_deletions_and_storage_cleanup(monkeypatch):
    monkeypatch.setattr("app.services.storage_service.settings.SUPABASE_URL", "")
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        u = await client.post("/api/auth/register", json={"email": "del@sec.dev", "password": "password123", "terms_accepted": True, "privacy_accepted": True})
        h = {"Authorization": f"Bearer {u.json()['access_token']}"}
        ws = (await client.post("/api/workspaces", json={"name": "Del WS"}, headers=h)).json()
        proj = (await client.post(f"/api/workspaces/{ws['id']}/projects", json={"name": "Del App"}, headers=h)).json()
        rep = (await client.post(f"/api/workspaces/{ws['id']}/reports", json={"project_id": proj["id"], "title": "Del Bug"}, headers=h)).json()

        att = (
            await client.post(
                f"/api/workspaces/{ws['id']}/reports/{rep['id']}/attachments",
                files={"file": ("shot.png", _make_png_bytes(), "image/png")},
                headers=h,
            )
        ).json()
        local_file = LOCAL_UPLOAD_DIR / att["file_path"]
        assert local_file.is_file()

        # Delete attachment (idempotent) + verify disk file removed
        assert (await client.delete(f"/api/workspaces/{ws['id']}/reports/{rep['id']}/attachments/{att['id']}", headers=h)).status_code == 204
        assert not local_file.exists()
        assert (await client.delete(f"/api/workspaces/{ws['id']}/reports/{rep['id']}/attachments/{att['id']}", headers=h)).status_code == 204

        # Delete report, project, workspace, user (all idempotent)
        assert (await client.delete(f"/api/workspaces/{ws['id']}/reports/{rep['id']}", headers=h)).status_code == 204
        assert (await client.delete(f"/api/workspaces/{ws['id']}/reports/{rep['id']}", headers=h)).status_code == 204
        assert (await client.delete(f"/api/workspaces/{ws['id']}/projects/{proj['id']}", headers=h)).status_code == 204
        assert (await client.delete(f"/api/workspaces/{ws['id']}/projects/{proj['id']}", headers=h)).status_code == 204
        assert (await client.delete(f"/api/workspaces/{ws['id']}", headers=h)).status_code == 204
        assert (await client.delete(f"/api/workspaces/{ws['id']}", headers=h)).status_code == 204

        # Delete self revokes token and removes user (even if user commented in another workspace)
        u2 = await client.post("/api/auth/register", json={"email": "del2@sec.dev", "password": "password123", "terms_accepted": True, "privacy_accepted": True})
        h2 = {"Authorization": f"Bearer {u2.json()['access_token']}"}
        ws2 = (await client.post("/api/workspaces", json={"name": "Del2 WS"}, headers=h2)).json()
        await client.post(
            f"/api/workspaces/{ws2['id']}/members",
            json={"email": "del@sec.dev", "role": "member"},
            headers=h2,
        )
        proj2 = (await client.post(f"/api/workspaces/{ws2['id']}/projects", json={"name": "Del2 App"}, headers=h2)).json()
        rep2 = (await client.post(f"/api/workspaces/{ws2['id']}/reports", json={"project_id": proj2["id"], "title": "Del2 Bug"}, headers=h2)).json()
        await client.post(
            f"/api/workspaces/{ws2['id']}/reports/{rep2['id']}/comments",
            json={"content": "comment from user being deleted"},
            headers=h,
        )

        assert (
            await client.request(
                "DELETE",
                "/api/auth/me",
                json={"password": "password123", "confirmation": "DELETE"},
                headers=h,
            )
        ).status_code == 204
        assert (await client.get("/api/auth/me", headers=h)).status_code == 401


# 12. Secret scrubbing, URL sanitization, and safe AI error messages
@pytest.mark.asyncio
async def test_12_sanitization_and_safe_ai_errors():
    cleaned_url = sanitize_url("https://app.example.com/reset?token=abc&page=2&code=xyz#access_token=999")
    assert "abc" not in cleaned_url
    assert "xyz" not in cleaned_url
    assert "#access_token" not in cleaned_url
    assert "page=2" in cleaned_url

    scrubbed = scrub_secrets("Authorization: Bearer my-secret-jwt-token and sk-1234567890abcdef1234 and ghp_1234567890abcdef1234")
    assert "my-secret-jwt-token" not in scrubbed
    assert "sk-1234567890abcdef1234" not in scrubbed
    assert "ghp_1234567890abcdef1234" not in scrubbed

    errs = sanitize_console_errors([{"message": "Failed with AIzaSyDummyKey12345678901234567890"}])
    assert "AIzaSyDummyKey" not in errs[0]["message"]

    # AI error messages must not leak .env paths or raw upstream error details
    provider = GeminiProvider(api_key="bad-key")
    mock_resp = MagicMock()
    mock_resp.status_code = 403
    with patch("app.services.ai_service.httpx.AsyncClient.post", new=AsyncMock(return_value=mock_resp)):
        with pytest.raises(Exception) as exc_info:
            await provider.generate_report(
                ReportContext(
                    user_description="bug",
                    page_url="https://example.com",
                    browser_info={},
                    viewport_info={},
                    console_errors=[],
                )
            )
        detail = getattr(exc_info.value, "detail", "")
        assert ".env" not in detail
        assert "GEMINI_API_KEY" not in detail
        assert "AIza" not in detail


# 13. Security headers, CSP, rate limiting, and ALLOWED_EXTENSION_IDS CORS
@pytest.mark.asyncio
async def test_13_headers_csp_rate_limits_and_extension_cors(monkeypatch):
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        res = await client.get("/api/health")
        assert res.headers.get("content-security-policy") is not None
        assert res.headers.get("permissions-policy") == "camera=(), microphone=(), geolocation=()"

        # Share rate limiter triggers 429
        statuses = []
        for _ in range(65):
            r = await client.get("/api/share/nonexistent-token")
            statuses.append(r.status_code)
        assert 429 in statuses

    monkeypatch.setattr(settings, "ALLOWED_EXTENSION_IDS", "abcdefghijklmnop,qrstuvwxyz123456")
    regex = _build_extension_origin_regex()
    assert regex is not None
    import re
    assert re.match(regex, "chrome-extension://abcdefghijklmnop")
    assert not re.match(regex, "chrome-extension://evil-extension-id")

    with pytest.raises(ValueError):
        Settings(ENVIRONMENT="production", SECRET_KEY="dev-secret-key-change-in-production")


# 14. RLS & private storage migration assertions
def test_14_rls_and_storage_migrations_complete():
    versions_dir = Path(__file__).resolve().parents[1] / "alembic" / "versions"
    m002 = (versions_dir / "002_rls_and_role_hardening.py").read_text(encoding="utf-8")
    m003 = (versions_dir / "003_private_storage_and_security_columns.py").read_text(encoding="utf-8")

    for table in (
        "users",
        "workspaces",
        "github_connections",
        "projects",
        "workspace_members",
        "reports",
        "ai_usage",
        "comments",
        "report_attachments",
    ):
        assert table in m002
    assert "ENABLE ROW LEVEL SECURITY" in m002
    assert "REVOKE ALL, REFERENCES, TRIGGER, TRUNCATE" in m002
    assert "ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL" in m002
    assert "FORCE ROW LEVEL SECURITY" not in m002

    assert "public = false" in m003
    assert "revoked_tokens" in m003
    assert "share_revoked_at" in m003
    assert "share_expires_at" in m003
    assert "storage_key" in m003


# 15. Chrome extension manifest & privacy assertions
def test_15_extension_manifest_and_privacy_controls():
    repo_root = Path(__file__).resolve().parents[3]
    manifest_path = repo_root / "apps" / "extension" / "public" / "manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))

    assert manifest["manifest_version"] == 3
    assert "content_scripts" not in manifest
    assert "activeTab" in manifest["permissions"]
    assert "scripting" in manifest["permissions"]

    metadata_ts = (repo_root / "apps" / "extension" / "src" / "lib" / "metadata.ts").read_text(encoding="utf-8")
    assert "sanitizeUrl" in metadata_ts
    assert "scrubSecrets" in metadata_ts
    assert "includeConsoleErrors" in metadata_ts


# 16. Alembic version role-grant cleanup assertions
def test_16_alembic_version_grants_cleanup():
    from alembic.config import Config
    from alembic.script import ScriptDirectory

    api_root = Path(__file__).resolve().parents[1]
    m005_path = api_root / "alembic" / "versions" / "005_revoke_alembic_version_grants.py"
    m005 = m005_path.read_text(encoding="utf-8")

    assert 'revision: str = "005_revoke_alembic_version_grants"' in m005
    assert 'down_revision: Union[str, None] = "004_user_consents"' in m005
    assert "REVOKE REFERENCES, TRIGGER, TRUNCATE ON TABLE public.alembic_version FROM {role};" in m005
    assert "GRANT REFERENCES, TRIGGER, TRUNCATE ON TABLE public.alembic_version TO {role};" in m005
    assert "ROLES = (\"anon\", \"authenticated\")" in m005
    assert "ROW LEVEL SECURITY" not in m005
    assert "storage.buckets" not in m005

    alembic_cfg = Config(str(api_root / "alembic.ini"))
    alembic_cfg.set_main_option("script_location", str(api_root / "alembic"))
    script = ScriptDirectory.from_config(alembic_cfg)
    assert script.get_heads() == ["008_google_oauth"]
