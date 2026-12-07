from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field, field_validator

from app.services.sanitization import sanitize_url, strip_xss

ReportStatus = Literal["new", "triaged", "in_progress", "resolved", "closed"]
ReportSeverity = Literal["critical", "high", "medium", "low", "unknown"]
MediaType = Literal["screenshot", "video"]


class RecordingUploadUrlRequest(BaseModel):
    workspace_id: UUID | None = None
    project_id: UUID | None = None
    video_content_type: str = "video/webm"
    video_size_bytes: int = Field(gt=0, le=25 * 1024 * 1024)
    poster_content_type: str = "image/png"


class RecordingUploadUrlResponse(BaseModel):
    storage_key_video: str
    video_upload_url: str
    video_public_url: str
    storage_key_poster: str
    poster_upload_url: str
    poster_public_url: str


class ReportCreate(BaseModel):
    project_id: UUID
    title: str = Field(min_length=1, max_length=500)
    description: str | None = None
    observed_behavior: str | None = None
    expected_behavior: str | None = None
    reproduction_steps: str | None = None
    severity: ReportSeverity = "unknown"
    page_url: str | None = Field(default=None, max_length=2048)
    browser_info: dict = Field(default_factory=dict)
    viewport_info: dict = Field(default_factory=dict)
    console_errors: list = Field(default_factory=list)
    media_type: MediaType = "screenshot"
    duration_ms: int | None = Field(default=None, ge=0, le=120000)
    poster_url: str | None = Field(default=None, max_length=2048)
    video_url: str | None = Field(default=None, max_length=2048)
    telemetry: dict | None = None

    @field_validator("title", "description", "observed_behavior", "expected_behavior", "reproduction_steps")
    @classmethod
    def _sanitize_text_fields(cls, v: str | None) -> str | None:
        return strip_xss(v)

    @field_validator("page_url")
    @classmethod
    def _sanitize_page_url(cls, v: str | None) -> str | None:
        return sanitize_url(v)


class ReportUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=500)
    description: str | None = None
    observed_behavior: str | None = None
    expected_behavior: str | None = None
    reproduction_steps: str | None = None
    severity: ReportSeverity | None = None
    status: ReportStatus | None = None

    @field_validator("title", "description", "observed_behavior", "expected_behavior", "reproduction_steps")
    @classmethod
    def _sanitize_text_fields(cls, v: str | None) -> str | None:
        return strip_xss(v)


class ReportStatusUpdate(BaseModel):
    status: ReportStatus


class ShareCreateRequest(BaseModel):
    expires_in_hours: int | None = Field(default=None, ge=1, le=8760)


class AttachmentResponse(BaseModel):
    id: UUID
    report_id: UUID
    file_name: str
    file_path: str
    signed_url: str | None = None
    file_type: str
    file_size: int
    content_type: str
    created_at: datetime

    model_config = {"from_attributes": True}


class PublicAttachmentResponse(BaseModel):
    id: UUID
    file_type: str
    signed_url: str


class PublicReportResponse(BaseModel):
    title: str
    description: str | None
    observed_behavior: str | None
    expected_behavior: str | None
    reproduction_steps: str | None
    severity: str
    status: str
    media_type: str = "screenshot"
    duration_ms: int | None = None
    poster_url: str | None = None
    video_url: str | None = None
    telemetry: dict | None = None
    page_url: str | None = None
    browser_info: dict = Field(default_factory=dict)
    viewport_info: dict = Field(default_factory=dict)
    created_at: datetime
    attachments: list[PublicAttachmentResponse] = []


class ReportResponse(BaseModel):
    id: UUID
    project_id: UUID
    workspace_id: UUID
    reporter_id: UUID | None
    title: str
    description: str | None
    observed_behavior: str | None
    expected_behavior: str | None
    reproduction_steps: str | None
    status: str
    severity: str
    page_url: str | None
    browser_info: dict
    viewport_info: dict
    console_errors: list
    media_type: str = "screenshot"
    duration_ms: int | None = None
    poster_url: str | None = None
    video_url: str | None = None
    telemetry: dict | None = None
    ai_generated_content: dict | None
    ai_reviewed: bool
    share_token: str | None
    share_revoked_at: datetime | None = None
    share_expires_at: datetime | None = None
    github_issue_url: str | None
    github_issue_number: int | None
    created_at: datetime
    updated_at: datetime
    attachments: list[AttachmentResponse] = []

    model_config = {"from_attributes": True}


class ReportListResponse(BaseModel):
    items: list[ReportResponse]
    total: int
    page: int
    page_size: int
