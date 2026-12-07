import secrets
from datetime import datetime, timedelta, timezone
from uuid import UUID

from fastapi import APIRouter, Body, Depends, HTTPException, Query, Response, status
from fastapi.responses import RedirectResponse
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.database import get_db
from app.dependencies import get_current_user, require_workspace_member
from app.middleware.rate_limit import rate_limit_report, rate_limit_share
from app.models.project import Project
from app.models.report import Report, utc_now
from app.models.user import User
from app.models.workspace import WorkspaceMember
from app.routers.attachments import serialize_attachment
from app.schemas.report import (
    PublicAttachmentResponse,
    PublicReportResponse,
    RecordingUploadUrlRequest,
    RecordingUploadUrlResponse,
    ReportCreate,
    ReportListResponse,
    ReportResponse,
    ReportStatusUpdate,
    ReportUpdate,
    ShareCreateRequest,
)
from app.services.sanitization import sanitize_console_errors, sanitize_url
from app.services.storage_service import (
    create_recording_upload_urls,
    create_signed_url,
    delete_stored_object,
    resolve_recording_media_url,
)

router = APIRouter(tags=["reports"])


async def _serialize_report(report: Report) -> ReportResponse:
    resp = ReportResponse.model_validate(report)
    resp.attachments = [await serialize_attachment(att) for att in report.attachments]
    if resp.media_type == "video":
        resp.video_url = await resolve_recording_media_url(report.video_url)
        resp.poster_url = await resolve_recording_media_url(report.poster_url)
    return resp


def _sanitize_telemetry(telemetry: dict | None) -> dict | None:
    if not isinstance(telemetry, dict):
        return None
    env = telemetry.get("env") if isinstance(telemetry.get("env"), dict) else {}
    console = telemetry.get("console") if isinstance(telemetry.get("console"), list) else []
    network = telemetry.get("network") if isinstance(telemetry.get("network"), list) else []
    actions = telemetry.get("actions") if isinstance(telemetry.get("actions"), list) else []

    sensitive_header_keys = {"authorization", "cookie", "set-cookie", "x-api-key", "api-key", "x-auth-token"}
    sanitized_network = []
    for entry in network[:300]:
        if not isinstance(entry, dict):
            continue
        item = dict(entry)
        if isinstance(item.get("headers"), dict):
            item["headers"] = {
                k: ("[REDACTED]" if str(k).lower() in sensitive_header_keys else v)
                for k, v in item["headers"].items()
            }
        sanitized_network.append(item)

    return {
        "env": env,
        "console": console[:500],
        "network": sanitized_network,
        "actions": actions[:300],
    }


@router.post(
    "/api/reports/upload-urls",
    response_model=RecordingUploadUrlResponse,
    dependencies=[Depends(rate_limit_report)],
)
async def create_video_upload_urls(
    _body: RecordingUploadUrlRequest,
    current_user: User = Depends(get_current_user),
) -> RecordingUploadUrlResponse:
    urls = await create_recording_upload_urls(str(current_user.id))
    return RecordingUploadUrlResponse(**urls)


def _as_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt


@router.post(
    "/api/workspaces/{workspace_id}/reports",
    response_model=ReportResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(rate_limit_report)],
)
async def create_report(
    workspace_id: UUID,
    body: ReportCreate,
    current_user: User = Depends(get_current_user),
    _: WorkspaceMember = Depends(require_workspace_member),
    db: AsyncSession = Depends(get_db),
) -> ReportResponse:
    project_res = await db.execute(
        select(Project).where(Project.id == body.project_id, Project.workspace_id == workspace_id)
    )
    if project_res.scalar_one_or_none() is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found in this workspace",
        )

    report = Report(
        project_id=body.project_id,
        workspace_id=workspace_id,
        reporter_id=current_user.id,
        title=body.title.strip(),
        description=body.description,
        observed_behavior=body.observed_behavior,
        expected_behavior=body.expected_behavior,
        reproduction_steps=body.reproduction_steps,
        severity=body.severity,
        page_url=sanitize_url(body.page_url),
        browser_info=body.browser_info,
        viewport_info=body.viewport_info,
        console_errors=sanitize_console_errors(body.console_errors),
        media_type=body.media_type,
        duration_ms=body.duration_ms,
        poster_url=body.poster_url,
        video_url=body.video_url,
        telemetry=_sanitize_telemetry(body.telemetry) if body.media_type == "video" else None,
        status="new",
    )
    db.add(report)
    await db.flush()

    res = await db.execute(
        select(Report).options(selectinload(Report.attachments)).where(Report.id == report.id)
    )
    loaded = res.scalar_one()
    return await _serialize_report(loaded)


@router.get(
    "/api/workspaces/{workspace_id}/reports",
    response_model=ReportListResponse,
    dependencies=[Depends(rate_limit_report)],
)
async def list_reports(
    workspace_id: UUID,
    status_filter: str | None = Query(default=None, alias="status"),
    severity: str | None = Query(default=None),
    project_id: UUID | None = Query(default=None),
    search: str | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    _: WorkspaceMember = Depends(require_workspace_member),
    db: AsyncSession = Depends(get_db),
) -> ReportListResponse:
    filters = [Report.workspace_id == workspace_id]
    if status_filter:
        filters.append(Report.status == status_filter)
    if severity:
        filters.append(Report.severity == severity)
    if project_id:
        filters.append(Report.project_id == project_id)
    if search and search.strip():
        term = f"%{search.strip()}%"
        filters.append(
            or_(
                Report.title.ilike(term),
                Report.description.ilike(term),
                Report.page_url.ilike(term),
            )
        )

    count_res = await db.execute(select(func.count(Report.id)).where(*filters))
    total = count_res.scalar_one()

    stmt = (
        select(Report)
        .options(selectinload(Report.attachments))
        .where(*filters)
        .order_by(Report.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    rows = (await db.execute(stmt)).scalars().all()
    items = []
    for r in rows:
        resp = ReportResponse.model_validate(r)
        resp.console_errors = []
        resp.attachments = []
        if resp.media_type == "video":
            resp.poster_url = await resolve_recording_media_url(r.poster_url)
            resp.video_url = await resolve_recording_media_url(r.video_url)
        items.append(resp)
    return ReportListResponse(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get(
    "/api/workspaces/{workspace_id}/reports/{report_id}",
    response_model=ReportResponse,
    dependencies=[Depends(rate_limit_report)],
)
async def get_report(
    workspace_id: UUID,
    report_id: UUID,
    _: WorkspaceMember = Depends(require_workspace_member),
    db: AsyncSession = Depends(get_db),
) -> ReportResponse:
    res = await db.execute(
        select(Report)
        .options(selectinload(Report.attachments))
        .where(Report.id == report_id, Report.workspace_id == workspace_id)
    )
    report = res.scalar_one_or_none()
    if report is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Report not found")
    return await _serialize_report(report)


@router.patch(
    "/api/workspaces/{workspace_id}/reports/{report_id}",
    response_model=ReportResponse,
    dependencies=[Depends(rate_limit_report)],
)
async def update_report(
    workspace_id: UUID,
    report_id: UUID,
    body: ReportUpdate,
    _: WorkspaceMember = Depends(require_workspace_member),
    db: AsyncSession = Depends(get_db),
) -> ReportResponse:
    res = await db.execute(
        select(Report)
        .options(selectinload(Report.attachments))
        .where(Report.id == report_id, Report.workspace_id == workspace_id)
    )
    report = res.scalar_one_or_none()
    if report is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Report not found")

    for field in (
        "title",
        "description",
        "observed_behavior",
        "expected_behavior",
        "reproduction_steps",
        "severity",
        "status",
    ):
        value = getattr(body, field)
        if value is not None:
            setattr(report, field, value.strip() if field == "title" else value)

    await db.flush()
    await db.refresh(report)
    return await _serialize_report(report)


@router.patch(
    "/api/workspaces/{workspace_id}/reports/{report_id}/status",
    response_model=ReportResponse,
    dependencies=[Depends(rate_limit_report)],
)
async def update_report_status(
    workspace_id: UUID,
    report_id: UUID,
    body: ReportStatusUpdate,
    _: WorkspaceMember = Depends(require_workspace_member),
    db: AsyncSession = Depends(get_db),
) -> ReportResponse:
    res = await db.execute(
        select(Report)
        .options(selectinload(Report.attachments))
        .where(Report.id == report_id, Report.workspace_id == workspace_id)
    )
    report = res.scalar_one_or_none()
    if report is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Report not found")

    report.status = body.status
    await db.flush()
    await db.refresh(report)
    return await _serialize_report(report)


@router.delete(
    "/api/workspaces/{workspace_id}/reports/{report_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(rate_limit_report)],
)
async def delete_report(
    workspace_id: UUID,
    report_id: UUID,
    _: WorkspaceMember = Depends(require_workspace_member),
    db: AsyncSession = Depends(get_db),
) -> None:
    res = await db.execute(
        select(Report)
        .options(selectinload(Report.attachments))
        .where(Report.id == report_id, Report.workspace_id == workspace_id)
    )
    report = res.scalar_one_or_none()
    if report is None:
        return

    for att in report.attachments:
        await delete_stored_object(att.storage_key, att.bucket, att.file_path)

    await db.delete(report)


@router.post(
    "/api/workspaces/{workspace_id}/reports/{report_id}/share",
    response_model=ReportResponse,
    dependencies=[Depends(rate_limit_report)],
)
async def generate_share_link(
    workspace_id: UUID,
    report_id: UUID,
    body: ShareCreateRequest | None = Body(default=None),
    _: WorkspaceMember = Depends(require_workspace_member),
    db: AsyncSession = Depends(get_db),
) -> ReportResponse:
    res = await db.execute(
        select(Report)
        .options(selectinload(Report.attachments))
        .where(Report.id == report_id, Report.workspace_id == workspace_id)
    )
    report = res.scalar_one_or_none()
    if report is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Report not found")

    report.share_token = secrets.token_urlsafe(32)
    report.share_revoked_at = None
    if body and body.expires_in_hours is not None:
        report.share_expires_at = utc_now() + timedelta(hours=body.expires_in_hours)
    else:
        report.share_expires_at = None

    await db.flush()
    await db.refresh(report)
    return await _serialize_report(report)


@router.delete(
    "/api/workspaces/{workspace_id}/reports/{report_id}/share",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(rate_limit_report)],
)
async def revoke_share_link(
    workspace_id: UUID,
    report_id: UUID,
    _: WorkspaceMember = Depends(require_workspace_member),
    db: AsyncSession = Depends(get_db),
) -> None:
    res = await db.execute(
        select(Report).where(Report.id == report_id, Report.workspace_id == workspace_id)
    )
    report = res.scalar_one_or_none()
    if report is None:
        return
    report.share_revoked_at = utc_now()
    await db.flush()


@router.get(
    "/api/share/{share_token}",
    response_model=PublicReportResponse,
    dependencies=[Depends(rate_limit_share)],
)
async def get_shared_report(
    share_token: str,
    response: Response,
    db: AsyncSession = Depends(get_db),
) -> PublicReportResponse:
    share_headers = {
        "Cache-Control": "no-store",
        "X-Robots-Tag": "noindex, nofollow",
    }
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Robots-Tag"] = "noindex, nofollow"

    res = await db.execute(
        select(Report)
        .options(selectinload(Report.attachments))
        .where(Report.share_token == share_token)
    )
    report = res.scalar_one_or_none()
    if report is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Shared report not found",
            headers=share_headers,
        )

    if report.share_revoked_at is not None:
        raise HTTPException(
            status_code=status.HTTP_410_GONE,
            detail="Shared report link has been revoked",
            headers=share_headers,
        )

    exp = _as_utc(report.share_expires_at)
    if exp is not None and exp <= utc_now():
        raise HTTPException(
            status_code=status.HTTP_410_GONE,
            detail="Shared report link has expired",
            headers=share_headers,
        )

    public_attachments = [
        PublicAttachmentResponse(
            id=att.id,
            file_type=att.file_type,
            signed_url=await create_signed_url(att.storage_key, att.bucket, att.file_path),
        )
        for att in report.attachments
    ]
    return PublicReportResponse(
        title=report.title,
        description=report.description,
        observed_behavior=report.observed_behavior,
        expected_behavior=report.expected_behavior,
        reproduction_steps=report.reproduction_steps,
        severity=report.severity,
        status=report.status,
        media_type=report.media_type,
        duration_ms=report.duration_ms,
        poster_url=await resolve_recording_media_url(report.poster_url) if report.media_type == "video" else None,
        video_url=await resolve_recording_media_url(report.video_url) if report.media_type == "video" else None,
        telemetry=report.telemetry if report.media_type == "video" else None,
        page_url=report.page_url if report.media_type == "video" else None,
        browser_info=report.browser_info if report.media_type == "video" else {},
        viewport_info=report.viewport_info if report.media_type == "video" else {},
        created_at=report.created_at,
        attachments=public_attachments,
    )


@router.get(
    "/api/share/{share_token}/poster",
    dependencies=[Depends(rate_limit_share)],
)
async def get_shared_report_poster(
    share_token: str,
    db: AsyncSession = Depends(get_db),
) -> RedirectResponse:
    share_headers = {
        "Cache-Control": "no-store",
        "X-Robots-Tag": "noindex, nofollow",
    }

    res = await db.execute(select(Report).where(Report.share_token == share_token))
    report = res.scalar_one_or_none()
    if report is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Shared report not found",
            headers=share_headers,
        )

    if report.share_revoked_at is not None:
        raise HTTPException(
            status_code=status.HTTP_410_GONE,
            detail="Shared report link has been revoked",
            headers=share_headers,
        )

    exp = _as_utc(report.share_expires_at)
    if exp is not None and exp <= utc_now():
        raise HTTPException(
            status_code=status.HTTP_410_GONE,
            detail="Shared report link has expired",
            headers=share_headers,
        )

    if not report.poster_url:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Poster not found",
            headers=share_headers,
        )

    signed_url = await resolve_recording_media_url(report.poster_url, expires_in=300)
    if not signed_url:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Poster not available",
            headers=share_headers,
        )

    return RedirectResponse(
        url=signed_url,
        status_code=status.HTTP_302_FOUND,
        headers=share_headers,
    )
