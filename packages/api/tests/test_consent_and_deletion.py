import io
from unittest.mock import AsyncMock, patch
from uuid import UUID

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from PIL import Image
from sqlalchemy import select

from app.database import AsyncSessionLocal, Base, engine
from app.main import app
from app.middleware.rate_limit import auth_limiter
from app.models.ai_usage import AIUsage
from app.models.comment import Comment
from app.models.github_connection import GitHubConnection
from app.models.report import Report, ReportAttachment
from app.models.user import User
from app.models.user_consent import UserConsent
from app.models.workspace import Workspace, WorkspaceMember
from app.services.crypto_service import encrypt_token
from app.services.storage_service import LOCAL_UPLOAD_DIR
from tests.conftest import assert_sqlite_test_engine


@pytest_asyncio.fixture(autouse=True)
async def setup_db():
    auth_limiter._hits.clear()
    assert_sqlite_test_engine(engine)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
        await conn.run_sync(Base.metadata.create_all)
    yield
    assert_sqlite_test_engine(engine)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)


def _png_bytes() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (4, 4), color="blue").save(buf, format="PNG")
    return buf.getvalue()


@pytest.mark.asyncio
async def test_register_requires_terms_and_privacy_consent():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        r1 = await client.post(
            "/api/auth/register",
            json={"email": "noconsent@sec.dev", "password": "password123"},
        )
        assert r1.status_code == 422

        r2 = await client.post(
            "/api/auth/register",
            json={
                "email": "noterms@sec.dev",
                "password": "password123",
                "terms_accepted": False,
                "privacy_accepted": True,
            },
        )
        assert r2.status_code == 422

        r3 = await client.post(
            "/api/auth/register",
            json={
                "email": "noprivacy@sec.dev",
                "password": "password123",
                "terms_accepted": True,
                "privacy_accepted": False,
            },
        )
        assert r3.status_code == 422


@pytest.mark.asyncio
async def test_register_records_immutable_consents_and_marketing_toggle():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        reg = await client.post(
            "/api/auth/register",
            json={
                "email": "consent@sec.dev",
                "password": "password123",
                "full_name": "Consent User",
                "terms_accepted": True,
                "privacy_accepted": True,
                "marketing_opt_in": False,
            },
            headers={"User-Agent": "BugSnapTest/1.0", "X-Forwarded-For": "203.0.113.10"},
        )
        assert reg.status_code == 201
        body = reg.json()
        token = body["access_token"]
        headers = {"Authorization": f"Bearer {token}"}
        assert body["user"]["marketing_opt_in"] is False
        assert body["user"]["terms_accepted_at"] is not None
        assert body["user"]["privacy_accepted_at"] is not None
        assert body["user"]["legal_policy_version"] == "2026-11-28"
        assert body["user"]["requires_policy_reacceptance"] is False

        consents_res = await client.get("/api/auth/me/consents", headers=headers)
        assert consents_res.status_code == 200
        consents = consents_res.json()
        assert len(consents) == 3
        by_type = {c["consent_type"]: c for c in consents}
        assert by_type["terms"]["accepted"] is True
        assert by_type["privacy"]["accepted"] is True
        assert by_type["marketing"]["accepted"] is False

        upd1 = await client.patch(
            "/api/auth/me",
            json={"marketing_opt_in": True},
            headers=headers,
        )
        assert upd1.status_code == 200
        assert upd1.json()["marketing_opt_in"] is True

        upd2 = await client.patch(
            "/api/auth/me",
            json={"marketing_opt_in": False},
            headers=headers,
        )
        assert upd2.status_code == 200
        assert upd2.json()["marketing_opt_in"] is False

        consents_after = (await client.get("/api/auth/me/consents", headers=headers)).json()
        assert len(consents_after) == 5


@pytest.mark.asyncio
async def test_deletion_requires_password_and_confirmation_and_handles_failures(monkeypatch):
    monkeypatch.setattr("app.services.storage_service.settings.SUPABASE_URL", "")
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        reg = await client.post(
            "/api/auth/register",
            json={
                "email": "reauth@sec.dev",
                "password": "password123",
                "terms_accepted": True,
                "privacy_accepted": True,
            },
        )
        headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}
        ws = (await client.post("/api/workspaces", json={"name": "Solo WS"}, headers=headers)).json()
        proj = (await client.post(f"/api/workspaces/{ws['id']}/projects", json={"name": "App"}, headers=headers)).json()
        rep = (
            await client.post(
                f"/api/workspaces/{ws['id']}/reports",
                json={"project_id": proj["id"], "title": "Bug"},
                headers=headers,
            )
        ).json()
        await client.post(
            f"/api/workspaces/{ws['id']}/reports/{rep['id']}/attachments",
            files={"file": ("shot.png", _png_bytes(), "image/png")},
            headers=headers,
        )

        # Wrong confirmation
        r_bad_conf = await client.request(
            "DELETE",
            "/api/auth/me",
            json={"password": "password123", "confirmation": "NOPE"},
            headers=headers,
        )
        assert r_bad_conf.status_code == 422

        # Wrong password
        r_bad_pw = await client.request(
            "DELETE",
            "/api/auth/me",
            json={"password": "wrongpassword", "confirmation": "DELETE"},
            headers=headers,
        )
        assert r_bad_pw.status_code == 403
        assert (await client.get("/api/auth/me", headers=headers)).status_code == 200

        # Storage deletion failure rolls back safely & keeps session active for retry
        with patch("app.routers.auth.delete_stored_object", new=AsyncMock(side_effect=RuntimeError("Storage down"))):
            with pytest.raises(RuntimeError):
                await client.request(
                    "DELETE",
                    "/api/auth/me",
                    json={"password": "password123", "confirmation": "DELETE"},
                    headers=headers,
                )
        assert (await client.get("/api/auth/me", headers=headers)).status_code == 200


@pytest.mark.asyncio
async def test_complete_account_deletion_transfers_shared_workspace_and_cleans_owned(monkeypatch):
    monkeypatch.setattr("app.services.storage_service.settings.SUPABASE_URL", "")
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        u1 = await client.post(
            "/api/auth/register",
            json={
                "email": "owner_del@sec.dev",
                "password": "password123",
                "terms_accepted": True,
                "privacy_accepted": True,
                "marketing_opt_in": True,
            },
        )
        u2 = await client.post(
            "/api/auth/register",
            json={
                "email": "teammate@sec.dev",
                "password": "password123",
                "terms_accepted": True,
                "privacy_accepted": True,
            },
        )
        u1_id = UUID(u1.json()["user"]["id"])
        u2_id = UUID(u2.json()["user"]["id"])
        h1 = {"Authorization": f"Bearer {u1.json()['access_token']}"}
        h2 = {"Authorization": f"Bearer {u2.json()['access_token']}"}

        # Solo workspace (will be deleted with its attachment)
        solo_ws = (await client.post("/api/workspaces", json={"name": "Solo WS"}, headers=h1)).json()
        solo_proj = (await client.post(f"/api/workspaces/{solo_ws['id']}/projects", json={"name": "Solo App"}, headers=h1)).json()
        solo_rep = (await client.post(f"/api/workspaces/{solo_ws['id']}/reports", json={"project_id": solo_proj["id"], "title": "Solo Bug"}, headers=h1)).json()
        solo_att = (
            await client.post(
                f"/api/workspaces/{solo_ws['id']}/reports/{solo_rep['id']}/attachments",
                files={"file": ("solo.png", _png_bytes(), "image/png")},
                headers=h1,
            )
        ).json()
        solo_file = LOCAL_UPLOAD_DIR / solo_att["file_path"]
        assert solo_file.is_file()

        # Shared workspace (u1 owns, u2 is member, u2 creates a report)
        shared_ws = (await client.post("/api/workspaces", json={"name": "Team WS"}, headers=h1)).json()
        await client.post(
            f"/api/workspaces/{shared_ws['id']}/members",
            json={"email": "teammate@sec.dev", "role": "member"},
            headers=h1,
        )
        shared_proj = (await client.post(f"/api/workspaces/{shared_ws['id']}/projects", json={"name": "Team App"}, headers=h1)).json()
        u1_rep = (await client.post(f"/api/workspaces/{shared_ws['id']}/reports", json={"project_id": shared_proj["id"], "title": "U1 Team Bug"}, headers=h1)).json()
        u2_rep = (await client.post(f"/api/workspaces/{shared_ws['id']}/reports", json={"project_id": shared_proj["id"], "title": "U2 Team Bug"}, headers=h2)).json()
        await client.post(
            f"/api/workspaces/{shared_ws['id']}/reports/{u2_rep['id']}/comments",
            json={"content": "u1 comment"},
            headers=h1,
        )

        # Seed GitHubConnection and AIUsage for u1
        async with AsyncSessionLocal() as session:
            session.add(
                GitHubConnection(
                    workspace_id=UUID(shared_ws["id"]),
                    user_id=u1_id,
                    github_user_id="12345",
                    github_username="owner_gh",
                    access_token=encrypt_token("gho_secret_token"),
                )
            )
            session.add(
                AIUsage(
                    workspace_id=UUID(shared_ws["id"]),
                    user_id=u1_id,
                    report_id=UUID(u1_rep["id"]),
                    operation="generate_report",
                    input_tokens=10,
                    output_tokens=20,
                    model_used="gemini-2.5-flash",
                )
            )
            await session.commit()

        # Preview shows 1 shared workspace and 1 solo workspace
        preview = (await client.get("/api/auth/me/deletion-preview", headers=h1)).json()
        assert preview["owned_solo_workspaces_count"] == 1
        assert len(preview["owned_shared_workspaces"]) == 1
        assert preview["github_connections_count"] == 1

        # Deleting without action for shared workspace returns 409
        r_conflict = await client.request(
            "DELETE",
            "/api/auth/me",
            json={"password": "password123", "confirmation": "DELETE"},
            headers=h1,
        )
        assert r_conflict.status_code == 409

        # Transfer shared workspace to u2 and delete account
        r_ok = await client.request(
            "DELETE",
            "/api/auth/me",
            json={
                "password": "password123",
                "confirmation": "DELETE",
                "workspace_actions": [
                    {
                        "workspace_id": shared_ws["id"],
                        "action": "transfer",
                        "new_owner_id": str(u2_id),
                    }
                ],
            },
            headers=h1,
        )
        assert r_ok.status_code == 204

        # Old token revoked, solo file removed, u2 still has Team WS & reports
        assert (await client.get("/api/auth/me", headers=h1)).status_code == 401
        assert not solo_file.exists()
        assert (await client.get(f"/api/workspaces/{shared_ws['id']}", headers=h2)).status_code == 200
        assert (await client.get(f"/api/workspaces/{shared_ws['id']}/reports/{u2_rep['id']}", headers=h2)).status_code == 200

        async with AsyncSessionLocal() as session:
            assert (await session.execute(select(User).where(User.id == u1_id))).scalar_one_or_none() is None
            assert (await session.execute(select(UserConsent).where(UserConsent.user_id == u1_id))).scalars().all() == []
            assert (await session.execute(select(GitHubConnection).where(GitHubConnection.user_id == u1_id))).scalars().all() == []
            assert (await session.execute(select(AIUsage).where(AIUsage.user_id == u1_id))).scalars().all() == []
            assert (await session.execute(select(Comment).where(Comment.user_id == u1_id))).scalars().all() == []
            transferred = (await session.execute(select(Workspace).where(Workspace.id == UUID(shared_ws["id"])))).scalar_one()
            assert transferred.owner_id == u2_id
            u1_report_row = (await session.execute(select(Report).where(Report.id == UUID(u1_rep["id"])))).scalar_one()
            assert u1_report_row.reporter_id is None
