import hashlib
import secrets
from datetime import datetime, timedelta, timezone

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.database import get_db
from app.dependencies import (
    CSRF_COOKIE_NAME,
    SESSION_COOKIE_NAME,
    extract_raw_token,
    get_current_user,
)
from app.middleware.rate_limit import rate_limit_auth
from app.models.ai_usage import AIUsage
from app.models.github_connection import GitHubConnection
from app.models.password_reset_token import PasswordResetToken
from app.models.report import Report, ReportAttachment
from app.models.user import User
from app.models.workspace import Workspace, WorkspaceMember
from app.schemas.auth import (
    LEGAL_POLICY_VERSION,
    AcceptLegalRequest,
    DeleteAccountRequest,
    DeletionPreviewResponse,
    ForgotPasswordRequest,
    LoginRequest,
    RegisterRequest,
    ResetPasswordRequest,
    SharedWorkspaceMemberPreview,
    SharedWorkspacePreview,
    TokenResponse,
    UserConsentResponse,
    UserResponse,
    UserUpdateRequest,
)
from app.services.auth_service import (
    create_access_token,
    create_user,
    decode_access_token,
    get_user_by_email,
    get_user_by_id,
    get_user_consents,
    hash_password,
    record_consent,
    revoke_token,
    verify_password,
)
from app.services.crypto_service import decrypt_token
import logging
from app.services.email_service import send_password_reset_email, send_welcome_email

logger = logging.getLogger(__name__)
from app.services.storage_service import delete_stored_object

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _is_https(request: Request) -> bool:
    return (
        request.url.scheme == "https"
        or request.headers.get("x-forwarded-proto", "").lower() == "https"
    )


def _set_auth_cookies(response: Response, request: Request, token: str) -> None:
    is_secure = _is_https(request)
    max_age = settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60
    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=token,
        httponly=True,
        secure=is_secure,
        samesite="lax",
        max_age=max_age,
        path="/",
    )
    response.set_cookie(
        key=CSRF_COOKIE_NAME,
        value=secrets.token_urlsafe(32),
        httponly=False,
        secure=is_secure,
        samesite="lax",
        max_age=max_age,
        path="/",
    )


def _clear_auth_cookies(response: Response, request: Request | None = None) -> None:
    is_secure = _is_https(request) if request is not None else False
    response.delete_cookie(
        key=SESSION_COOKIE_NAME,
        path="/",
        httponly=True,
        secure=is_secure,
        samesite="lax",
    )
    response.delete_cookie(
        key=CSRF_COOKIE_NAME,
        path="/",
        httponly=False,
        secure=is_secure,
        samesite="lax",
    )


def _client_metadata(request: Request) -> tuple[str | None, str | None]:
    forwarded = request.headers.get("x-forwarded-for", "")
    ip = forwarded.split(",")[0].strip() if forwarded else (request.client.host if request.client else None)
    ua = request.headers.get("user-agent")
    return ip or None, ua or None


async def _revoke_github_oauth_token(encrypted_token: str) -> None:
    """Best-effort revocation of a GitHub OAuth token before deleting the DB row."""
    if not settings.GITHUB_CLIENT_ID or not settings.GITHUB_CLIENT_SECRET:
        return
    try:
        plain_token = decrypt_token(encrypted_token)
        async with httpx.AsyncClient(timeout=5.0) as client:
            await client.request(
                "DELETE",
                f"https://api.github.com/applications/{settings.GITHUB_CLIENT_ID}/token",
                auth=(settings.GITHUB_CLIENT_ID, settings.GITHUB_CLIENT_SECRET),
                json={"access_token": plain_token},
                headers={"Accept": "application/vnd.github+json"},
            )
    except Exception:
        # Never block account deletion if GitHub API is unreachable or token already expired
        pass


@router.post(
    "/register",
    response_model=TokenResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(rate_limit_auth)],
)
async def register(
    body: RegisterRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
) -> TokenResponse:
    existing = await get_user_by_email(db, body.email)
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists",
        )

    ip_address, user_agent = _client_metadata(request)
    user = await create_user(
        db,
        email=body.email,
        password=body.password,
        full_name=body.full_name,
        terms_accepted=body.terms_accepted,
        privacy_accepted=body.privacy_accepted,
        marketing_opt_in=body.marketing_opt_in,
        policy_version=body.policy_version,
        ip_address=ip_address,
        user_agent=user_agent,
    )
    token = create_access_token(user.id, user.email, user.token_version)
    _set_auth_cookies(response, request, token)
    try:
        await send_welcome_email(user.email, user.full_name)
    except Exception as exc:
        logger.warning("Failed to send welcome email to %s: %s", user.email, exc)
    return TokenResponse(access_token=token, user=UserResponse.model_validate(user))


@router.post("/login", response_model=TokenResponse, dependencies=[Depends(rate_limit_auth)])
async def login(
    body: LoginRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
) -> TokenResponse:
    user = await get_user_by_email(db, body.email)
    if user is None or not verify_password(body.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )

    token = create_access_token(user.id, user.email, user.token_version)
    _set_auth_cookies(response, request, token)
    return TokenResponse(access_token=token, user=UserResponse.model_validate(user))


@router.post("/logout")
async def logout(
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
) -> dict:
    raw_token, _ = extract_raw_token(request)
    if raw_token:
        payload = decode_access_token(raw_token)
        if payload and payload.get("jti") and payload.get("exp"):
            exp_dt = datetime.fromtimestamp(float(payload["exp"]), tz=timezone.utc)
            await revoke_token(db, payload["jti"], exp_dt)
    _clear_auth_cookies(response, request)
    return {"message": "Logged out successfully"}


@router.get("/me", response_model=UserResponse)
async def get_me(current_user: User = Depends(get_current_user)) -> UserResponse:
    return UserResponse.model_validate(current_user)


@router.patch("/me", response_model=UserResponse)
async def update_me(
    body: UserUpdateRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> UserResponse:
    user = await get_user_by_id(db, current_user.id)
    if user is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found")
    if body.full_name is not None:
        user.full_name = body.full_name.strip() or None
    if body.marketing_opt_in is not None and body.marketing_opt_in != user.marketing_opt_in:
        user.marketing_opt_in = body.marketing_opt_in
        ip_address, user_agent = _client_metadata(request)
        await record_consent(
            db,
            user_id=user.id,
            consent_type="marketing",
            accepted=body.marketing_opt_in,
            policy_version=user.legal_policy_version or LEGAL_POLICY_VERSION,
            ip_address=ip_address,
            user_agent=user_agent,
        )
    await db.flush()
    await db.refresh(user)
    return UserResponse.model_validate(user)


@router.post("/me/accept-legal", response_model=UserResponse)
async def accept_legal_update(
    body: AcceptLegalRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> UserResponse:
    user = await get_user_by_id(db, current_user.id)
    if user is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found")

    now = datetime.now(timezone.utc)
    user.terms_accepted_at = now
    user.privacy_accepted_at = now
    user.legal_policy_version = body.policy_version
    ip_address, user_agent = _client_metadata(request)

    for consent_type in ("terms", "privacy"):
        await record_consent(
            db,
            user_id=user.id,
            consent_type=consent_type,
            accepted=True,
            policy_version=body.policy_version,
            ip_address=ip_address,
            user_agent=user_agent,
        )
    await db.flush()
    await db.refresh(user)
    return UserResponse.model_validate(user)


@router.get("/me/consents", response_model=list[UserConsentResponse])
async def list_my_consents(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[UserConsentResponse]:
    rows = await get_user_consents(db, current_user.id)
    return [UserConsentResponse.model_validate(r) for r in rows]


@router.get("/me/deletion-preview", response_model=DeletionPreviewResponse)
async def get_deletion_preview(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> DeletionPreviewResponse:
    owned_workspaces = (
        await db.execute(select(Workspace).where(Workspace.owner_id == current_user.id))
    ).scalars().all()

    shared_previews: list[SharedWorkspacePreview] = []
    solo_count = 0
    for ws in owned_workspaces:
        other_members = (
            await db.execute(
                select(WorkspaceMember, User)
                .join(User, User.id == WorkspaceMember.user_id)
                .where(
                    WorkspaceMember.workspace_id == ws.id,
                    WorkspaceMember.user_id != current_user.id,
                )
            )
        ).all()
        if other_members:
            shared_previews.append(
                SharedWorkspacePreview(
                    id=ws.id,
                    name=ws.name,
                    members=[
                        SharedWorkspaceMemberPreview(
                            user_id=u.id,
                            email=u.email,
                            full_name=u.full_name,
                            role=m.role,
                        )
                        for m, u in other_members
                    ],
                )
            )
        else:
            solo_count += 1

    owned_ws_ids = [ws.id for ws in owned_workspaces]
    reports_count = 0
    attachments_count = 0
    if owned_ws_ids:
        reports_count = (
            await db.execute(
                select(func.count(Report.id)).where(Report.workspace_id.in_(owned_ws_ids))
            )
        ).scalar_one()
        attachments_count = (
            await db.execute(
                select(func.count(ReportAttachment.id))
                .join(Report, Report.id == ReportAttachment.report_id)
                .where(Report.workspace_id.in_(owned_ws_ids))
            )
        ).scalar_one()

    gh_count = (
        await db.execute(
            select(func.count(GitHubConnection.id)).where(GitHubConnection.user_id == current_user.id)
        )
    ).scalar_one()

    return DeletionPreviewResponse(
        owned_shared_workspaces=shared_previews,
        owned_solo_workspaces_count=solo_count,
        reports_count=reports_count,
        attachments_count=attachments_count,
        github_connections_count=gh_count,
    )


@router.delete("/me", status_code=status.HTTP_204_NO_CONTENT)
async def delete_me(
    body: DeleteAccountRequest,
    request: Request,
    response: Response,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> None:
    user = await get_user_by_id(db, current_user.id)
    if user is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found")

    if not verify_password(body.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Incorrect password. Please re-enter your password to confirm account deletion.",
        )

    action_map = {item.workspace_id: item for item in body.workspace_actions}
    owned_workspaces = (
        await db.execute(select(Workspace).where(Workspace.owner_id == user.id))
    ).scalars().all()

    workspaces_to_delete: list[Workspace] = []

    for ws in owned_workspaces:
        other_members = (
            await db.execute(
                select(WorkspaceMember).where(
                    WorkspaceMember.workspace_id == ws.id,
                    WorkspaceMember.user_id != user.id,
                )
            )
        ).scalars().all()

        if not other_members:
            workspaces_to_delete.append(ws)
            continue

        ws_action = action_map.get(ws.id)
        if ws_action is None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Workspace '{ws.name}' has other members. Choose whether to transfer ownership or delete it.",
            )

        if ws_action.action == "transfer":
            if ws_action.new_owner_id is None:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Select a new owner for workspace '{ws.name}'.",
                )
            target_member = next(
                (m for m in other_members if m.user_id == ws_action.new_owner_id), None
            )
            if target_member is None:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Selected new owner must be an existing member of the workspace.",
                )
            ws.owner_id = target_member.user_id
            target_member.role = "admin"
        else:
            workspaces_to_delete.append(ws)

    # Revoke and delete GitHub OAuth connections created by this user
    gh_connections = (
        await db.execute(select(GitHubConnection).where(GitHubConnection.user_id == user.id))
    ).scalars().all()
    for conn in gh_connections:
        await _revoke_github_oauth_token(conn.access_token)
        await db.delete(conn)

    # Clean up stored attachment objects for workspaces being deleted
    delete_ws_ids = [ws.id for ws in workspaces_to_delete]
    if delete_ws_ids:
        att_rows = (
            await db.execute(
                select(ReportAttachment)
                .join(Report, Report.id == ReportAttachment.report_id)
                .where(Report.workspace_id.in_(delete_ws_ids))
            )
        ).scalars().all()
        for att in att_rows:
            await delete_stored_object(att.storage_key, att.bucket, att.file_path)

    for ws in workspaces_to_delete:
        await db.delete(ws)

    # Anonymize reports authored by this user in remaining (shared/other) workspaces
    await db.execute(
        update(Report).where(Report.reporter_id == user.id).values(reporter_id=None)
    )

    # Remove personal AI usage records
    ai_rows = (
        await db.execute(select(AIUsage).where(AIUsage.user_id == user.id))
    ).scalars().all()
    for row in ai_rows:
        await db.delete(row)

    await db.flush()
    await db.delete(user)
    await db.flush()

    raw_token, _ = extract_raw_token(request)
    if raw_token:
        payload = decode_access_token(raw_token)
        if payload and payload.get("jti") and payload.get("exp"):
            exp_dt = datetime.fromtimestamp(float(payload["exp"]), tz=timezone.utc)
            await revoke_token(db, payload["jti"], exp_dt)

    _clear_auth_cookies(response)


@router.post("/forgot-password", dependencies=[Depends(rate_limit_auth)])
async def forgot_password(
    body: ForgotPasswordRequest,
    db: AsyncSession = Depends(get_db),
):
    normalized_email = body.email.strip().lower()
    user = await get_user_by_email(db, normalized_email)

    if user is not None:
        now = datetime.now(timezone.utc)
        await db.execute(
            update(PasswordResetToken)
            .where(
                PasswordResetToken.user_id == user.id,
                PasswordResetToken.used_at.is_(None),
            )
            .values(used_at=now)
        )
        raw_token = secrets.token_urlsafe(32)
        token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
        reset_record = PasswordResetToken(
            user_id=user.id,
            token_hash=token_hash,
            expires_at=now + timedelta(minutes=30),
        )
        db.add(reset_record)
        await db.commit()

        reset_url = f"{settings.FRONTEND_URL.rstrip('/')}/reset-password?token={raw_token}"
        await send_password_reset_email(user.email, reset_url)

    return {"message": "If an account with that email exists, a password reset link has been sent."}


@router.post("/reset-password", dependencies=[Depends(rate_limit_auth)])
async def reset_password(
    body: ResetPasswordRequest,
    db: AsyncSession = Depends(get_db),
):
    token_hash = hashlib.sha256(body.token.encode("utf-8")).hexdigest()
    result = await db.execute(
        select(PasswordResetToken).where(PasswordResetToken.token_hash == token_hash)
    )
    reset_record = result.scalar_one_or_none()
    now = datetime.now(timezone.utc)

    if reset_record is None or reset_record.used_at is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or expired password reset token.",
        )

    expires_at = reset_record.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at <= now:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or expired password reset token.",
        )

    user = await get_user_by_id(db, reset_record.user_id)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or expired password reset token.",
        )

    user.hashed_password = hash_password(body.new_password)
    user.token_version += 1
    reset_record.used_at = now
    await db.commit()

    return {"message": "Password has been reset successfully."}
