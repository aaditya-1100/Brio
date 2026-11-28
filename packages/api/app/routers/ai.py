import base64
from datetime import datetime, timezone
from pathlib import Path
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.config import settings
from app.database import get_db
from app.dependencies import get_current_user, require_workspace_member
from app.middleware.rate_limit import rate_limit_ai
from app.models.ai_usage import AIUsage
from app.models.report import Report
from app.models.user import User
from app.models.workspace import WorkspaceMember
from app.routers.reports import _serialize_report
from app.schemas.report import ReportResponse
from app.services.ai_service import ReportContext, get_ai_provider
from app.services.storage_service import LOCAL_UPLOAD_DIR, SUPABASE_BUCKET, create_signed_url

router = APIRouter(
    prefix="/api/workspaces/{workspace_id}/reports/{report_id}/ai",
    tags=["ai"],
)

FREE_MONTHLY_AI_LIMIT = 50


class AIReviewRequest(BaseModel):
    reviewed: bool = True


async def _generate_and_save(
    workspace_id: UUID,
    report_id: UUID,
    operation: str,
    current_user: User,
    db: AsyncSession,
) -> ReportResponse:
    res = await db.execute(
        select(Report)
        .options(selectinload(Report.attachments))
        .where(Report.id == report_id, Report.workspace_id == workspace_id)
    )
    report = res.scalar_one_or_none()
    if report is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Report not found")

    month_start = datetime.now(timezone.utc).replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    usage_count_res = await db.execute(
        select(func.count(AIUsage.id)).where(
            AIUsage.workspace_id == workspace_id,
            AIUsage.created_at >= month_start,
        )
    )
    if usage_count_res.scalar_one() >= FREE_MONTHLY_AI_LIMIT:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Workspace monthly AI limit ({FREE_MONTHLY_AI_LIMIT} generations) reached.",
        )

    screenshot_b64 = None
    screenshot_mime = "image/webp"
    if report.attachments:
        first = report.attachments[0]
        local_rel: str | None = None
        if first.bucket == "local" and first.storage_key:
            local_rel = first.storage_key
        elif first.file_path.startswith("/api/attachments/files/"):
            local_rel = first.file_path.removeprefix("/api/attachments/files/")
        elif first.storage_key and not first.file_path.startswith("http") and not settings.SUPABASE_URL:
            local_rel = first.storage_key

        if local_rel:
            local_file = (LOCAL_UPLOAD_DIR / local_rel).resolve()
            if local_file.is_relative_to(LOCAL_UPLOAD_DIR) and local_file.is_file():
                screenshot_b64 = base64.b64encode(Path(local_file).read_bytes()).decode("ascii")
                screenshot_mime = first.file_type
        elif settings.SUPABASE_URL:
            fetch_url: str | None = None
            if first.storage_key and (first.bucket == SUPABASE_BUCKET or settings.SUPABASE_SERVICE_ROLE_KEY):
                fetch_url = await create_signed_url(first.storage_key, first.bucket, first.file_path)
            elif first.file_path.startswith("https://") and first.file_path.startswith(
                settings.SUPABASE_URL.rstrip("/") + "/"
            ):
                fetch_url = first.file_path

            if fetch_url and fetch_url.startswith("https://"):
                max_bytes = 10 * 1024 * 1024  # 10 MB
                try:
                    async with httpx.AsyncClient(timeout=10.0, follow_redirects=False) as client:
                        async with client.stream("GET", fetch_url) as resp:
                            if resp.status_code == 200:
                                content_len = resp.headers.get("content-length")
                                if not (content_len and int(content_len) > max_bytes):
                                    chunks: list[bytes] = []
                                    total = 0
                                    too_large = False
                                    async for chunk in resp.aiter_bytes():
                                        total += len(chunk)
                                        if total > max_bytes:
                                            too_large = True
                                            break
                                        chunks.append(chunk)
                                    if not too_large:
                                        screenshot_b64 = base64.b64encode(b"".join(chunks)).decode("ascii")
                                        screenshot_mime = first.file_type
                except (httpx.HTTPError, ValueError):
                    pass

    provider = get_ai_provider()
    structured, in_tokens, out_tokens = await provider.generate_report(
        ReportContext(
            user_description=report.description,
            page_url=report.page_url,
            browser_info=report.browser_info,
            viewport_info=report.viewport_info,
            console_errors=report.console_errors,
            screenshot_base64=screenshot_b64,
            screenshot_mime=screenshot_mime,
        )
    )

    report.ai_generated_content = structured.model_dump()
    report.title = structured.title
    report.description = structured.description
    report.observed_behavior = structured.observed_behavior
    report.expected_behavior = structured.expected_behavior
    report.reproduction_steps = "\n".join(
        f"{idx + 1}. {step}" for idx, step in enumerate(structured.reproduction_steps)
    )
    if structured.suggested_severity in {"critical", "high", "medium", "low", "unknown"}:
        report.severity = structured.suggested_severity
    report.ai_reviewed = False

    db.add(
        AIUsage(
            workspace_id=workspace_id,
            user_id=current_user.id,
            report_id=report_id,
            operation=operation,
            input_tokens=in_tokens,
            output_tokens=out_tokens,
            model_used=provider.model_name,
        )
    )
    await db.flush()
    await db.refresh(report)
    return await _serialize_report(report)


@router.post("/generate", response_model=ReportResponse, dependencies=[Depends(rate_limit_ai)])
async def generate_ai_report(
    workspace_id: UUID,
    report_id: UUID,
    current_user: User = Depends(get_current_user),
    _: WorkspaceMember = Depends(require_workspace_member),
    db: AsyncSession = Depends(get_db),
) -> ReportResponse:
    return await _generate_and_save(workspace_id, report_id, "generate_report", current_user, db)


@router.post("/regenerate", response_model=ReportResponse, dependencies=[Depends(rate_limit_ai)])
async def regenerate_ai_report(
    workspace_id: UUID,
    report_id: UUID,
    current_user: User = Depends(get_current_user),
    _: WorkspaceMember = Depends(require_workspace_member),
    db: AsyncSession = Depends(get_db),
) -> ReportResponse:
    return await _generate_and_save(workspace_id, report_id, "regenerate", current_user, db)


@router.patch("/review", response_model=ReportResponse)
async def mark_ai_reviewed(
    workspace_id: UUID,
    report_id: UUID,
    body: AIReviewRequest,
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

    report.ai_reviewed = body.reviewed
    await db.flush()
    await db.refresh(report)
    return await _serialize_report(report)
