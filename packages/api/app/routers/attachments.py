from pathlib import Path
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.database import get_db
from app.dependencies import get_current_user, require_workspace_member
from app.middleware.rate_limit import rate_limit_upload
from app.models.report import Report, ReportAttachment
from app.models.user import User
from app.models.workspace import WorkspaceMember
from app.schemas.report import AttachmentResponse
from app.services.storage_service import (
    LOCAL_UPLOAD_DIR,
    create_signed_url,
    delete_stored_object,
    save_attachment,
    verify_local_attachment_token,
)

router = APIRouter(tags=["attachments"])


async def serialize_attachment(att: ReportAttachment) -> AttachmentResponse:
    signed = await create_signed_url(att.storage_key, att.bucket, att.file_path)
    resp = AttachmentResponse.model_validate(att)
    resp.signed_url = signed
    return resp


@router.post(
    "/api/workspaces/{workspace_id}/reports/{report_id}/attachments",
    response_model=AttachmentResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(rate_limit_upload)],
)
async def upload_attachment(
    workspace_id: UUID,
    report_id: UUID,
    file: UploadFile = File(...),
    content_type_label: str = Form(default="screenshot"),
    _: WorkspaceMember = Depends(require_workspace_member),
    db: AsyncSession = Depends(get_db),
) -> AttachmentResponse:
    res = await db.execute(
        select(Report).where(Report.id == report_id, Report.workspace_id == workspace_id)
    )
    if res.scalar_one_or_none() is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Report not found")

    storage_key, bucket, mime_type, file_size, clean_name = await save_attachment(
        str(workspace_id), str(report_id), file
    )

    attachment = ReportAttachment(
        report_id=report_id,
        file_name=clean_name,
        file_path=storage_key,
        storage_key=storage_key,
        bucket=bucket,
        file_type=mime_type,
        file_size=file_size,
        content_type=content_type_label,
        metadata_json={},
    )
    db.add(attachment)
    await db.flush()
    await db.refresh(attachment)
    return await serialize_attachment(attachment)


@router.get(
    "/api/workspaces/{workspace_id}/reports/{report_id}/attachments",
    response_model=list[AttachmentResponse],
)
async def list_attachments(
    workspace_id: UUID,
    report_id: UUID,
    _: WorkspaceMember = Depends(require_workspace_member),
    db: AsyncSession = Depends(get_db),
) -> list[AttachmentResponse]:
    res = await db.execute(
        select(Report).where(Report.id == report_id, Report.workspace_id == workspace_id)
    )
    if res.scalar_one_or_none() is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Report not found")

    att_res = await db.execute(
        select(ReportAttachment)
        .where(ReportAttachment.report_id == report_id)
        .order_by(ReportAttachment.created_at.asc())
    )
    return [await serialize_attachment(a) for a in att_res.scalars().all()]


@router.get(
    "/api/workspaces/{workspace_id}/reports/{report_id}/attachments/{attachment_id}/signed-url"
)
async def get_attachment_signed_url(
    workspace_id: UUID,
    report_id: UUID,
    attachment_id: UUID,
    _: WorkspaceMember = Depends(require_workspace_member),
    db: AsyncSession = Depends(get_db),
) -> dict:
    res = await db.execute(
        select(ReportAttachment)
        .join(Report, Report.id == ReportAttachment.report_id)
        .where(
            ReportAttachment.id == attachment_id,
            ReportAttachment.report_id == report_id,
            Report.workspace_id == workspace_id,
        )
    )
    att = res.scalar_one_or_none()
    if att is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Attachment not found")

    signed_url = await create_signed_url(att.storage_key, att.bucket, att.file_path)
    return {
        "signed_url": signed_url,
        "expires_in": settings.SIGNED_URL_EXPIRY_SECONDS,
    }


@router.delete(
    "/api/workspaces/{workspace_id}/reports/{report_id}/attachments/{attachment_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
async def delete_attachment(
    workspace_id: UUID,
    report_id: UUID,
    attachment_id: UUID,
    _: WorkspaceMember = Depends(require_workspace_member),
    db: AsyncSession = Depends(get_db),
) -> None:
    res = await db.execute(
        select(ReportAttachment)
        .join(Report, Report.id == ReportAttachment.report_id)
        .where(
            ReportAttachment.id == attachment_id,
            ReportAttachment.report_id == report_id,
            Report.workspace_id == workspace_id,
        )
    )
    att = res.scalar_one_or_none()
    if att is None:
        return
    await delete_stored_object(att.storage_key, att.bucket, att.file_path)
    await db.delete(att)


@router.get("/api/attachments/signed/{token}")
async def serve_signed_local_attachment(token: str, response: Response) -> FileResponse:
    """Serve locally stored attachment via short-lived HMAC-signed URL."""
    storage_key = verify_local_attachment_token(token)
    target = (LOCAL_UPLOAD_DIR / storage_key).resolve()
    if not target.is_relative_to(LOCAL_UPLOAD_DIR) or not target.is_file():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Attachment not found")
    return FileResponse(
        Path(target),
        headers={"Cache-Control": "private, no-store"},
    )


@router.get("/api/attachments/files/{file_path:path}")
async def serve_local_attachment(
    file_path: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> FileResponse:
    """Serve locally stored screenshots in dev mode (when Supabase Storage is not configured)."""
    target = (LOCAL_UPLOAD_DIR / file_path).resolve()
    if not target.is_relative_to(LOCAL_UPLOAD_DIR) or not target.is_file():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Attachment not found")

    parts = target.relative_to(LOCAL_UPLOAD_DIR).parts
    if not parts:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Attachment not found")
    try:
        workspace_id = UUID(parts[0])
    except ValueError:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Attachment not found")

    membership = (
        await db.execute(
            select(WorkspaceMember).where(
                WorkspaceMember.workspace_id == workspace_id,
                WorkspaceMember.user_id == current_user.id,
            )
        )
    ).scalar_one_or_none()
    if membership is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have access to this workspace",
        )

    return FileResponse(Path(target), headers={"Cache-Control": "private, no-store"})
