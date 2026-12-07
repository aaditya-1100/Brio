from datetime import datetime, timedelta, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.database import get_db
from app.dependencies import get_current_user, require_workspace_admin, require_workspace_member
from app.middleware.rate_limit import rate_limit_github
from app.models.github_connection import GitHubConnection
from app.models.report import Report
from app.models.user import User
from app.models.workspace import WorkspaceMember
from app.routers.reports import _serialize_report
from app.schemas.report import ReportResponse
from app.services.github_service import (
    create_github_issue,
    decrypt_token,
    encrypt_token,
    exchange_code_for_token,
    fetch_github_user,
    get_github_oauth_url,
    list_github_repos,
    sign_oauth_state,
    validate_repo_full_name,
    verify_oauth_state,
)
from app.config import settings
from app.services.sanitization import sanitize_url, scrub_secrets
from app.services.storage_service import create_signed_url, resolve_recording_media_url

router = APIRouter(tags=["github"])


class GitHubCallbackRequest(BaseModel):
    code: str
    state: str
    workspace_id: UUID | None = None


class GitHubExportRequest(BaseModel):
    repo_full_name: str
    include_screenshot_link: bool = True


@router.get("/api/github/auth-url", dependencies=[Depends(rate_limit_github)])
async def github_auth_url(
    workspace_id: UUID = Query(...),
    current_user: User = Depends(get_current_user),
    _: WorkspaceMember = Depends(require_workspace_admin),
) -> dict:
    state = sign_oauth_state(workspace_id, current_user.id)
    return {"url": get_github_oauth_url(state=state)}


@router.post("/api/github/callback", dependencies=[Depends(rate_limit_github)])
async def github_callback(
    body: GitHubCallbackRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    workspace_id = verify_oauth_state(body.state, current_user.id)
    if body.workspace_id is not None and body.workspace_id != workspace_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Workspace mismatch in OAuth state.",
        )

    membership = (
        await db.execute(
            select(WorkspaceMember).where(
                WorkspaceMember.workspace_id == workspace_id,
                WorkspaceMember.user_id == current_user.id,
            )
        )
    ).scalar_one_or_none()
    if membership is None or membership.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Workspace admin permissions required",
        )

    token_data = await exchange_code_for_token(body.code)
    access_token = token_data["access_token"]
    gh_user = await fetch_github_user(access_token)

    expires_in = token_data.get("expires_in")
    token_expires_at = (
        datetime.now(timezone.utc) + timedelta(seconds=int(expires_in))
        if expires_in is not None
        else None
    )

    existing = (
        await db.execute(
            select(GitHubConnection).where(GitHubConnection.workspace_id == workspace_id)
        )
    ).scalars().first()

    if existing is not None:
        existing.user_id = current_user.id
        existing.github_user_id = str(gh_user["id"])
        existing.github_username = gh_user["login"]
        existing.access_token = encrypt_token(access_token)
        existing.token_type = token_data.get("token_type", "bearer")
        existing.scope = token_data.get("scope")
        existing.connected_at = datetime.now(timezone.utc)
        existing.token_expires_at = token_expires_at
        conn = existing
    else:
        conn = GitHubConnection(
            workspace_id=workspace_id,
            user_id=current_user.id,
            github_user_id=str(gh_user["id"]),
            github_username=gh_user["login"],
            access_token=encrypt_token(access_token),
            token_type=token_data.get("token_type", "bearer"),
            scope=token_data.get("scope"),
            token_expires_at=token_expires_at,
        )
        db.add(conn)
    await db.flush()
    return {
        "connected": True,
        "github_username": conn.github_username,
        "workspace_id": str(conn.workspace_id),
    }


@router.get("/api/github/connections", dependencies=[Depends(rate_limit_github)])
async def get_connections(
    workspace_id: UUID = Query(...),
    _: WorkspaceMember = Depends(require_workspace_member),
    db: AsyncSession = Depends(get_db),
) -> list[dict]:
    rows = (
        await db.execute(
            select(GitHubConnection).where(GitHubConnection.workspace_id == workspace_id)
        )
    ).scalars().all()
    return [
        {
            "id": str(c.id),
            "github_username": c.github_username,
            "scope": c.scope,
            "connected_at": c.connected_at.isoformat(),
        }
        for c in rows
    ]


@router.delete(
    "/api/github/connections/{connection_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(rate_limit_github)],
)
async def delete_connection(
    connection_id: UUID,
    workspace_id: UUID = Query(...),
    _: WorkspaceMember = Depends(require_workspace_admin),
    db: AsyncSession = Depends(get_db),
) -> None:
    res = await db.execute(
        select(GitHubConnection).where(
            GitHubConnection.id == connection_id,
            GitHubConnection.workspace_id == workspace_id,
        )
    )
    conn = res.scalar_one_or_none()
    if conn is None:
        return
    await db.delete(conn)


@router.get("/api/github/repos", dependencies=[Depends(rate_limit_github)])
async def get_repos(
    workspace_id: UUID = Query(...),
    _: WorkspaceMember = Depends(require_workspace_member),
    db: AsyncSession = Depends(get_db),
) -> list[dict]:
    conn = (
        await db.execute(
            select(GitHubConnection)
            .where(GitHubConnection.workspace_id == workspace_id)
            .order_by(GitHubConnection.connected_at.desc())
        )
    ).scalars().first()
    if conn is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No GitHub account connected to this workspace",
        )
    return await list_github_repos(decrypt_token(conn.access_token))


@router.post(
    "/api/workspaces/{workspace_id}/reports/{report_id}/github/export",
    response_model=ReportResponse,
    dependencies=[Depends(rate_limit_github)],
)
async def export_report_to_github(
    workspace_id: UUID,
    report_id: UUID,
    body: GitHubExportRequest,
    _: WorkspaceMember = Depends(require_workspace_member),
    db: AsyncSession = Depends(get_db),
) -> ReportResponse:
    validate_repo_full_name(body.repo_full_name)

    res = await db.execute(
        select(Report)
        .options(selectinload(Report.attachments))
        .where(Report.id == report_id, Report.workspace_id == workspace_id)
    )
    report = res.scalar_one_or_none()
    if report is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Report not found")

    if report.ai_generated_content and not report.ai_reviewed:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please review and approve the AI-generated report before exporting to GitHub.",
        )

    conn = (
        await db.execute(
            select(GitHubConnection)
            .where(GitHubConnection.workspace_id == workspace_id)
            .order_by(GitHubConnection.connected_at.desc())
        )
    ).scalars().first()
    if conn is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No GitHub account connected to this workspace.",
        )

    sections = []
    if getattr(report, "media_type", "screenshot") == "video":
        if report.description:
            sections.append(scrub_secrets(report.description))

        total_sec = max(0, (report.duration_ms or 0) // 1000)
        mm_ss = f"{total_sec // 60:02d}:{total_sec % 60:02d}"
        frontend_base = (settings.FRONTEND_URL or "https://bugsnap-flow.vercel.app").rstrip("/")
        share_url = (
            f"{frontend_base}/share/{report.share_token}"
            if report.share_token
            else f"{frontend_base}/workspaces/{report.workspace_id}/reports/{report.id}"
        )
        backend_base = (settings.BACKEND_URL or "").strip().rstrip("/")
        if report.poster_url and report.share_token and backend_base:
            poster_url = f"{backend_base}/api/share/{report.share_token}/poster"
        else:
            poster_url = await resolve_recording_media_url(report.poster_url) or ""
        if poster_url:
            sections.append(f"[![Watch Bug Recording ({mm_ss})]({poster_url})]({share_url})")
        sections.append(f"**Watch interactive replay + console/network logs:** {share_url}")

        telemetry = report.telemetry if isinstance(report.telemetry, dict) else {}
        env = telemetry.get("env") if isinstance(telemetry.get("env"), dict) else {}
        safe_url = sanitize_url(report.page_url) if report.page_url else (env.get("url") or "N/A")
        browser = env.get("browser") or (report.browser_info or {}).get("name") or "Unknown"
        os_name = env.get("os") or (report.browser_info or {}).get("os") or "Unknown"
        viewport = env.get("viewport") or (
            f"{report.viewport_info.get('width', '?')}x{report.viewport_info.get('height', '?')}"
            if isinstance(report.viewport_info, dict) and report.viewport_info
            else "Unknown"
        )
        sections.append(
            f"**Page:** {safe_url} | **Browser:** {browser} | **OS:** {os_name} | **Viewport:** {viewport} | **Duration:** {mm_ss}"
        )

        def _fmt_ts(t_ms: int | float | None) -> str:
            sec = max(0, int((t_ms or 0) // 1000))
            return f"{sec // 60:02d}:{sec % 60:02d}"

        network_entries = [
            n for n in (telemetry.get("network") or [])
            if isinstance(n, dict) and (n.get("failed") or (isinstance(n.get("status"), int) and n["status"] >= 400))
        ]
        if network_entries:
            lines = [
                f"- `{_fmt_ts(n.get('tMs'))}` **{n.get('method', 'GET')}** `{n.get('status', 'ERR')}` {scrub_secrets(str(n.get('url', '')))}"
                for n in network_entries[:20]
            ]
            sections.append(
                f"<details>\n<summary>Failed Network Requests ({len(network_entries)})</summary>\n\n"
                + "\n".join(lines)
                + "\n</details>"
            )

        console_errors = [
            c for c in (telemetry.get("console") or [])
            if isinstance(c, dict) and c.get("level") in ("error", "pageerror", "unhandledrejection")
        ]
        if console_errors:
            lines = [
                f"- `{_fmt_ts(c.get('tMs'))}` `{scrub_secrets(str(c.get('message', ''))[:240])}`"
                for c in console_errors[:20]
            ]
            sections.append(
                f"<details>\n<summary>Console Errors ({len(console_errors)})</summary>\n\n"
                + "\n".join(lines)
                + "\n</details>"
            )

        actions = [a for a in (telemetry.get("actions") or []) if isinstance(a, dict)]
        if actions:
            lines = [
                f"- `{_fmt_ts(a.get('tMs'))}` **{a.get('type', 'action')}** {scrub_secrets(str(a.get('label') or a.get('url') or a.get('selector') or ''))[:160]}"
                for a in actions[:25]
            ]
            sections.append(
                f"<details>\n<summary>Key User Steps ({len(actions)})</summary>\n\n"
                + "\n".join(lines)
                + "\n</details>"
            )
    else:
        if report.description:
            sections.append(f"### Description\n{scrub_secrets(report.description)}")
        if report.observed_behavior:
            sections.append(f"### Observed Behavior\n{scrub_secrets(report.observed_behavior)}")
        if report.expected_behavior:
            sections.append(f"### Expected Behavior\n{scrub_secrets(report.expected_behavior)}")
        if report.reproduction_steps:
            sections.append(f"### Reproduction Steps\n{scrub_secrets(report.reproduction_steps)}")

        safe_url = sanitize_url(report.page_url) if report.page_url else None
        meta_lines = [
            f"- **Severity**: `{report.severity}`",
            f"- **Page URL**: {safe_url or 'N/A'}",
            f"- **Viewport**: {report.viewport_info}",
            f"- **Browser**: {report.browser_info}",
        ]
        sections.append("### Technical Context\n" + "\n".join(meta_lines))

        if body.include_screenshot_link and report.attachments:
            att_links = []
            for att in report.attachments:
                signed_url = await create_signed_url(att.storage_key, att.bucket, att.file_path)
                att_links.append(f"- [{att.file_name}]({signed_url})")
            sections.append("### Evidence\n" + "\n".join(att_links))

    sections.append("---\n*Reported with [BugSnap](https://bugsnap-flow.vercel.app)*")
    issue_body = "\n\n".join(sections)

    issue = await create_github_issue(
        access_token=decrypt_token(conn.access_token),
        repo_full_name=body.repo_full_name,
        title=scrub_secrets(report.title) or report.title,
        body=issue_body,
        labels=["bug"],
    )

    report.github_issue_url = issue["html_url"]
    report.github_issue_number = issue["number"]
    await db.flush()
    await db.refresh(report)
    return await _serialize_report(report)
