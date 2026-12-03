import pytest
from httpx import ASGITransport, AsyncClient

from app.main import app


@pytest.mark.asyncio
async def test_session_cookie_persistence_attributes_and_logout():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="https://testserver") as client:
        email = "session_persist_test@example.com"
        password = "StrongPassword123!"

        reg = await client.post(
            "/api/auth/register",
            json={
                "email": email,
                "password": password,
                "full_name": "Session Test",
                "terms_accepted": True,
                "privacy_accepted": True,
                "marketing_opt_in": False,
            },
        )
        assert reg.status_code == 201, reg.text

        set_cookie_headers = reg.headers.get_list("set-cookie")
        session_header = next((h for h in set_cookie_headers if h.startswith("bugsnap_session=")), "")
        csrf_header = next((h for h in set_cookie_headers if h.startswith("bugsnap_csrf=")), "")

        assert session_header, "Missing bugsnap_session Set-Cookie header"
        assert csrf_header, "Missing bugsnap_csrf Set-Cookie header"
        assert "Max-Age=604800" in session_header
        assert "HttpOnly" in session_header
        assert "SameSite=lax" in session_header.lower() or "samesite=lax" in session_header.lower()
        assert "Path=/" in session_header
        assert "Max-Age=604800" in csrf_header

        me = await client.get("/api/auth/me")
        assert me.status_code == 200
        assert me.json()["email"] == email

        csrf_cookie = client.cookies.get("bugsnap_csrf")
        assert csrf_cookie
        logout = await client.post(
            "/api/auth/logout",
            headers={
                "X-CSRF-Token": csrf_cookie,
                "Origin": "https://testserver",
            },
        )
        assert logout.status_code == 200

        me_after_logout = await client.get("/api/auth/me")
        assert me_after_logout.status_code == 401
