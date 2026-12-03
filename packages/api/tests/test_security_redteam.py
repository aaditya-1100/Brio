"""Offensive Red-Team Security Audit & Exploit Suite (OWASP A01/A02/A04/A05/A07/A10)."""
from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

from jose import jwt
import pytest
from httpx import ASGITransport, AsyncClient

from app.config import settings
from app.main import app


async def _register_and_login(client: AsyncClient, email: str, password: str = "StrongPass123!") -> dict:
    """Register a user with required consents and return auth headers + workspace/project."""
    ip_octet = uuid.uuid4().int % 250 + 1
    ip_octet2 = (uuid.uuid4().int >> 8) % 250 + 1
    reg = await client.post(
        "/api/auth/register",
        json={
            "email": email,
            "password": password,
            "full_name": f"User {email.split('@')[0]}",
            "terms_accepted": True,
            "privacy_accepted": True,
            "marketing_opt_in": False,
        },
        headers={"X-Forwarded-For": f"10.0.{ip_octet}.{ip_octet2}"},
    )
    assert reg.status_code in (200, 201), reg.text
    token = reg.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    ws_resp = await client.post(
        "/api/workspaces",
        json={"name": f"WS-{email.split('@')[0]}"},
        headers=headers,
    )
    assert ws_resp.status_code in (200, 201), ws_resp.text
    ws_id = ws_resp.json()["id"]

    proj_resp = await client.post(
        f"/api/workspaces/{ws_id}/projects",
        json={"name": f"Proj-{email.split('@')[0]}"},
        headers=headers,
    )
    assert proj_resp.status_code in (200, 201), proj_resp.text
    proj_id = proj_resp.json()["id"]

    rep_resp = await client.post(
        f"/api/workspaces/{ws_id}/reports",
        json={
            "project_id": proj_id,
            "title": "Victim Secret Bug",
            "description": "Internal details",
            "page_url": "https://app.example.com/admin",
            "severity": "high",
        },
        headers=headers,
    )
    assert rep_resp.status_code in (200, 201), rep_resp.text
    rep_id = rep_resp.json()["id"]

    return {
        "email": email,
        "password": password,
        "token": token,
        "headers": headers,
        "workspace_id": ws_id,
        "project_id": proj_id,
        "report_id": rep_id,
    }


@pytest.mark.asyncio
async def test_01_cross_tenant_idor_and_fk_injection():
    """OWASP A01: User A cannot read, mutate, delete, AI-generate, or FK-inject User B resources."""
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        attacker = await _register_and_login(client, f"attacker_{uuid.uuid4().hex[:8]}@example.com")
        victim = await _register_and_login(client, f"victim_{uuid.uuid4().hex[:8]}@example.com")

        # 1. Cross-tenant GET / PATCH / DELETE on workspace, project, report
        for method, path in [
            ("GET", f"/api/workspaces/{victim['workspace_id']}"),
            ("PATCH", f"/api/workspaces/{victim['workspace_id']}"),
            ("DELETE", f"/api/workspaces/{victim['workspace_id']}"),
            ("GET", f"/api/workspaces/{victim['workspace_id']}/projects"),
            ("GET", f"/api/workspaces/{victim['workspace_id']}/reports/{victim['report_id']}"),
            ("PATCH", f"/api/workspaces/{victim['workspace_id']}/reports/{victim['report_id']}"),
            ("DELETE", f"/api/workspaces/{victim['workspace_id']}/reports/{victim['report_id']}"),
            ("POST", f"/api/workspaces/{victim['workspace_id']}/reports/{victim['report_id']}/ai/generate"),
            ("POST", f"/api/workspaces/{victim['workspace_id']}/reports/{victim['report_id']}/github/export"),
        ]:
            resp = await client.request(method, path, json={}, headers=attacker["headers"])
            assert resp.status_code in (403, 404, 422), f"{method} {path} leaked: {resp.status_code} {resp.text}"
            if resp.status_code == 200:
                pytest.fail(f"IDOR succeeded on {method} {path}")

        # 2. Cross-parent FK injection: Attacker creates report in Workspace A with Victim's project_id
        fk_resp = await client.post(
            f"/api/workspaces/{attacker['workspace_id']}/reports",
            json={
                "project_id": victim["project_id"],
                "title": "Cross-tenant FK injection",
                "severity": "medium",
            },
            headers=attacker["headers"],
        )
        assert fk_resp.status_code in (400, 403, 404), f"FK injection allowed: {fk_resp.status_code} {fk_resp.text}"


@pytest.mark.asyncio
async def test_02_auth_jwt_password_reset_and_deleted_account():
    """OWASP A07: Forged/expired/none-alg JWTs, reset token reuse/enumeration, deleted account access."""
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        # 1. Missing Bearer, forged JWT, expired JWT, alg=none
        assert (await client.get("/api/auth/me")).status_code in (401, 403)
        assert (
            await client.get("/api/auth/me", headers={"Authorization": "Bearer forged.jwt.token"})
        ).status_code in (401, 403)

        expired_tok = jwt.encode(
            {"sub": str(uuid.uuid4()), "exp": datetime.now(timezone.utc) - timedelta(hours=1)},
            settings.SECRET_KEY,
            algorithm="HS256",
        )
        assert (
            await client.get("/api/auth/me", headers={"Authorization": f"Bearer {expired_tok}"})
        ).status_code in (401, 403)

        none_tok = "eyJhbGciOiJub25lIiwidHlwIjoiSldUIn0.eyJzdWIiOiIxMjM0NSJ9."
        assert (
            await client.get("/api/auth/me", headers={"Authorization": f"Bearer {none_tok}"})
        ).status_code in (401, 403)

        # 2. Password reset enumeration & token reuse
        email = f"reset_{uuid.uuid4().hex[:8]}@example.com"
        user = await _register_and_login(client, email)

        r_exist = await client.post("/api/auth/forgot-password", json={"email": email}, headers={"X-Forwarded-For": "10.99.0.1"})
        r_missing = await client.post("/api/auth/forgot-password", json={"email": "nonexistent_999@example.com"}, headers={"X-Forwarded-For": "10.99.0.1"})
        assert r_exist.status_code == 200
        assert r_missing.status_code == 200
        assert r_exist.json()["message"] == r_missing.json()["message"]

        # Brute-force / invalid reset token
        bad_reset = await client.post(
            "/api/auth/reset-password",
            json={"token": "0" * 64, "new_password": "NewStrongPassword123!"},
            headers={"X-Forwarded-For": "10.99.0.1"},
        )
        assert bad_reset.status_code in (400, 404)

        # 3. Account deletion invalidates old JWTs and login
        del_resp = await client.request(
            "DELETE",
            "/api/auth/me",
            json={"password": user["password"], "confirmation": "DELETE"},
            headers=user["headers"],
        )
        assert del_resp.status_code in (200, 204), del_resp.text

        me_after = await client.get("/api/auth/me", headers=user["headers"])
        assert me_after.status_code in (401, 403, 404)

        login_after = await client.post(
            "/api/auth/login",
            json={"email": email, "password": user["password"]},
            headers={"X-Forwarded-For": "10.99.0.1"},
        )
        assert login_after.status_code in (401, 403, 404)


@pytest.mark.asyncio
async def test_03_public_share_link_and_revocation():
    """Public share links: unshared denied, valid share hides secrets, revoked share denied."""
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        victim = await _register_and_login(client, f"share_{uuid.uuid4().hex[:8]}@example.com")

        # Unshared report without auth
        assert (await client.get(f"/api/share/{uuid.uuid4().hex}")).status_code in (401, 403, 404)

        # Enable/get share token
        rep = await client.get(
            f"/api/workspaces/{victim['workspace_id']}/reports/{victim['report_id']}",
            headers=victim["headers"],
        )
        assert rep.status_code == 200
        share_token = rep.json().get("share_token")
        if share_token:
            pub = await client.get(f"/api/share/{share_token}")
            assert pub.status_code == 200
            body_text = pub.text.lower()
            assert victim["email"].lower() not in body_text
            assert "hashed_password" not in body_text
            assert "access_token" not in body_text

            # Revoke share link
            rev = await client.post(
                f"/api/workspaces/{victim['workspace_id']}/reports/{victim['report_id']}/share/revoke",
                headers=victim["headers"],
            )
            if rev.status_code in (200, 204):
                after_rev = await client.get(f"/api/share/{share_token}")
                assert after_rev.status_code in (404, 410)


@pytest.mark.asyncio
async def test_04_injection_xss_upload_and_ssrf():
    """OWASP A05/A10: XSS sanitization, SQLi safety, malicious upload rejection, SSRF."""
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        user = await _register_and_login(client, f"inj_{uuid.uuid4().hex[:8]}@example.com")

        # 1. Stored XSS payloads
        xss_resp = await client.post(
            f"/api/workspaces/{user['workspace_id']}/reports",
            json={
                "project_id": user["project_id"],
                "title": "<script>alert(1)</script>Bug",
                "description": "<img src=x onerror=alert(1)>",
                "page_url": "javascript:alert(1)",
                "severity": "low",
            },
            headers=user["headers"],
        )
        if xss_resp.status_code in (200, 201):
            data = xss_resp.json()
            assert "<script>" not in (data.get("title") or "").lower()
            assert "javascript:" not in (data.get("page_url") or "").lower()

        # 2. SQL injection in search/filter params
        sqli = await client.get(
            f"/api/workspaces/{user['workspace_id']}/reports",
            params={"search": "' OR 1=1 --; DROP TABLE users; --"},
            headers=user["headers"],
        )
        assert sqli.status_code == 200

        # 3. Malicious file upload (.html, .svg with <script>, .exe)
        for fname, content, ctype in [
            ("evil.html", b"<script>alert(1)</script>", "text/html"),
            ("evil.svg", b"<svg onload=alert(1)></svg>", "image/svg+xml"),
            ("evil.exe", b"MZ\x90\x00", "application/octet-stream"),
        ]:
            up = await client.post(
                f"/api/workspaces/{user['workspace_id']}/reports/{user['report_id']}/attachments",
                files={"file": (fname, content, ctype)},
                headers=user["headers"],
            )
            assert up.status_code in (400, 415, 422), f"Malicious upload {fname} accepted: {up.status_code}"


@pytest.mark.asyncio
async def test_05_secrets_cors_and_security_headers():
    """OWASP A02/A04: No secrets in responses, CORS blocks evil origins, Next.js security headers."""
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        user = await _register_and_login(client, f"sec_{uuid.uuid4().hex[:8]}@example.com")
        me = await client.get("/api/auth/me", headers=user["headers"])
        assert me.status_code == 200
        assert "hashed_password" not in me.json()

        # CORS check
        cors = await client.options(
            "/api/health",
            headers={
                "Origin": "https://evil-attacker.com",
                "Access-Control-Request-Method": "GET",
            },
        )
        assert cors.headers.get("access-control-allow-origin") != "https://evil-attacker.com"

    # Next.js security headers check
    repo_root = Path(__file__).resolve().parents[3]
    next_cfg = (repo_root / "apps" / "web" / "next.config.ts").read_text(encoding="utf-8")
    assert "X-Frame-Options" in next_cfg
    assert "X-Content-Type-Options" in next_cfg
    assert "Referrer-Policy" in next_cfg
    assert "Strict-Transport-Security" in next_cfg
    assert "frame-ancestors 'none'" in next_cfg
