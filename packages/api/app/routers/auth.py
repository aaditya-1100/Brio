import secrets
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import select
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
from app.models.report import Report, ReportAttachment
from app.models.user import User
from app.models.workspace import Workspace
from app.schemas.auth import (
    LoginRequest,
    RegisterRequest,
    TokenResponse,
    UserResponse,
    UserUpdateRequest,
)
from app.services.auth_service import (
    create_access_token,
    create_user,
    decode_access_token,
    get_user_by_email,
    get_user_by_id,
    revoke_token,
    verify_password,
)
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


def _clear_auth_cookies(response: Response) -> None:
    response.delete_cookie(key=SESSION_COOKIE_NAME, path="/")
    response.delete_cookie(key=CSRF_COOKIE_NAME, path="/")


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

    user = await create_user(db, email=body.email, password=body.password, full_name=body.full_name)
    token = create_access_token(user.id, user.email)
    _set_auth_cookies(response, request, token)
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

    token = create_access_token(user.id, user.email)
    _set_auth_cookies(response, request, token)
    return TokenResponse(access_token=token, user=UserResponse.model_validate(user))


@router.post("/logout")
async def logout(
    request: Request,
    response: Response,
    _: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    raw_token, _ = extract_raw_token(request)
    if raw_token:
        payload = decode_access_token(raw_token)
        if payload and payload.get("jti") and payload.get("exp"):
            exp_dt = datetime.fromtimestamp(float(payload["exp"]), tz=timezone.utc)
            await revoke_token(db, payload["jti"], exp_dt)
    _clear_auth_cookies(response)
    return {"message": "Logged out successfully"}


@router.get("/me", response_model=UserResponse)
async def get_me(current_user: User = Depends(get_current_user)) -> UserResponse:
    return UserResponse.model_validate(current_user)


@router.patch("/me", response_model=UserResponse)
async def update_me(
    body: UserUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> UserResponse:
    user = await get_user_by_id(db, current_user.id)
    if user is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found")
    if body.full_name is not None:
        user.full_name = body.full_name.strip() or None
    await db.flush()
    await db.refresh(user)
    return UserResponse.model_validate(user)


@router.delete("/me", status_code=status.HTTP_204_NO_CONTENT)
async def delete_me(
    request: Request,
    response: Response,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> None:
    user = await get_user_by_id(db, current_user.id)
    if user is not None:
        # Clean up stored attachments in workspaces owned by this user (which will cascade-delete)
        owned_ws_ids = (
            await db.execute(select(Workspace.id).where(Workspace.owner_id == user.id))
        ).scalars().all()
        if owned_ws_ids:
            att_rows = (
                await db.execute(
                    select(ReportAttachment)
                    .join(Report, Report.id == ReportAttachment.report_id)
                    .where(Report.workspace_id.in_(owned_ws_ids))
                )
            ).scalars().all()
            for att in att_rows:
                await delete_stored_object(att.storage_key, att.bucket, att.file_path)

        await db.delete(user)

    raw_token, _ = extract_raw_token(request)
    if raw_token:
        payload = decode_access_token(raw_token)
        if payload and payload.get("jti") and payload.get("exp"):
            exp_dt = datetime.fromtimestamp(float(payload["exp"]), tz=timezone.utc)
            await revoke_token(db, payload["jti"], exp_dt)

    _clear_auth_cookies(response)
