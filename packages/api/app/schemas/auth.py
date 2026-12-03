from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field, field_validator, model_validator

LEGAL_POLICY_VERSION = "2026-11-28"


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    full_name: str | None = Field(default=None, max_length=255)
    terms_accepted: bool
    privacy_accepted: bool
    marketing_opt_in: bool = False
    policy_version: str = Field(default=LEGAL_POLICY_VERSION, min_length=1, max_length=50)

    @field_validator("terms_accepted")
    @classmethod
    def must_accept_terms(cls, v: bool) -> bool:
        if not v:
            raise ValueError("You must accept the Terms of Service to create an account.")
        return v

    @field_validator("privacy_accepted")
    @classmethod
    def must_accept_privacy(cls, v: bool) -> bool:
        if not v:
            raise ValueError("You must accept the Privacy Policy to create an account.")
        return v


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    token: str = Field(min_length=1, max_length=256)
    new_password: str = Field(min_length=8, max_length=128)


class UserResponse(BaseModel):
    id: UUID
    email: EmailStr
    full_name: str | None = None
    avatar_url: str | None = None
    marketing_opt_in: bool = False
    terms_accepted_at: datetime | None = None
    privacy_accepted_at: datetime | None = None
    legal_policy_version: str | None = None
    requires_policy_reacceptance: bool = False
    created_at: datetime

    model_config = {"from_attributes": True}

    @model_validator(mode="after")
    def compute_reacceptance(self) -> "UserResponse":
        self.requires_policy_reacceptance = self.legal_policy_version != LEGAL_POLICY_VERSION
        return self


class UserUpdateRequest(BaseModel):
    full_name: str | None = Field(default=None, max_length=255)
    marketing_opt_in: bool | None = None


class AcceptLegalRequest(BaseModel):
    terms_accepted: bool
    privacy_accepted: bool
    policy_version: str = Field(default=LEGAL_POLICY_VERSION, min_length=1, max_length=50)

    @field_validator("terms_accepted")
    @classmethod
    def must_accept_terms(cls, v: bool) -> bool:
        if not v:
            raise ValueError("You must accept the Terms of Service.")
        return v

    @field_validator("privacy_accepted")
    @classmethod
    def must_accept_privacy(cls, v: bool) -> bool:
        if not v:
            raise ValueError("You must accept the Privacy Policy.")
        return v


class UserConsentResponse(BaseModel):
    id: UUID
    consent_type: str
    policy_version: str
    accepted: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class SharedWorkspaceMemberPreview(BaseModel):
    user_id: UUID
    email: str
    full_name: str | None = None
    role: str


class SharedWorkspacePreview(BaseModel):
    id: UUID
    name: str
    members: list[SharedWorkspaceMemberPreview]


class DeletionPreviewResponse(BaseModel):
    owned_shared_workspaces: list[SharedWorkspacePreview]
    owned_solo_workspaces_count: int
    reports_count: int
    attachments_count: int
    github_connections_count: int


class WorkspaceDeletionAction(BaseModel):
    workspace_id: UUID
    action: Literal["transfer", "delete"]
    new_owner_id: UUID | None = None


class DeleteAccountRequest(BaseModel):
    password: str = Field(min_length=1)
    confirmation: str
    workspace_actions: list[WorkspaceDeletionAction] = Field(default_factory=list)

    @field_validator("confirmation")
    @classmethod
    def must_match_delete(cls, v: str) -> str:
        if v.strip() != "DELETE":
            raise ValueError("Please type DELETE to confirm permanent account deletion.")
        return v


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse
