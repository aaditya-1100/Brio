import hmac
from urllib.parse import urlsplit
from uuid import UUID

from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.database import AsyncSessionLocal, ensure_tables_initialized, get_db
from app.models.user import User
from app.models.workspace import WorkspaceMember
from app.services.auth_service import decode_access_token, get_user_by_id, is_token_revoked

security = HTTPBearer(auto_error=False)

SESSION_COOKIE_NAME = "bugsnap_session"
CSRF_COOKIE_NAME = "bugsnap_csrf"
UNSAFE_METHODS = {"POST", "PUT", "PATCH", "DELETE"}


def _origin_from_url(url: str) -> str:
    parts = urlsplit(url)
    if parts.scheme and parts.netloc:
        return f"{parts.scheme}://{parts.netloc}".lower()
    return ""


def _validate_csrf_and_origin(request: Request) -> None:
    csrf_cookie = request.cookies.get(CSRF_COOKIE_NAME) or ""
    csrf_header = request.headers.get("x-csrf-token") or ""
    if not csrf_cookie or not csrf_header or not hmac.compare_digest(csrf_cookie, csrf_header):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="CSRF token validation failed",
        )

    origin = request.headers.get("origin")
    referer = request.headers.get("referer")
    candidate_origin = _origin_from_url(origin) if origin else (_origin_from_url(referer) if referer else "")

    allowed = {o.rstrip("/").lower() for o in settings.cors_origins_list}
    request_origin = f"{request.url.scheme}://{request.url.netloc}".lower()
    allowed.add(request_origin)

    if not candidate_origin or candidate_origin not in allowed:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid request origin",
        )


def extract_raw_token(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = None,
) -> tuple[str | None, bool]:
    if credentials is not None and credentials.credentials:
        return credentials.credentials, False
    auth_header = request.headers.get("authorization")
    if auth_header and auth_header.lower().startswith("bearer "):
        token = auth_header[7:].strip()
        if token:
            return token, False
    cookie_token = request.cookies.get(SESSION_COOKIE_NAME)
    if cookie_token:
        return cookie_token, True
    return None, False


async def get_current_user(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
) -> User:
    token, used_cookie = extract_raw_token(request, credentials)
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
            headers={"WWW-Authenticate": "Bearer"},
        )

    payload = decode_access_token(token)
    if payload is None or "sub" not in payload:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if used_cookie and request.method.upper() in UNSAFE_METHODS:
        _validate_csrf_and_origin(request)

    try:
        user_id = UUID(payload["sub"])
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token subject",
        )

    await ensure_tables_initialized()
    async with AsyncSessionLocal() as db:
        if await is_token_revoked(db, payload.get("jti")):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Token has been revoked",
                headers={"WWW-Authenticate": "Bearer"},
            )
        user = await get_user_by_id(db, user_id)

    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found",
        )
    if payload.get("tv", 0) != user.token_version:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token has been revoked",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return user


async def require_workspace_member(
    workspace_id: UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> WorkspaceMember:
    """Enforce server-side workspace membership on every workspace-scoped endpoint."""
    result = await db.execute(
        select(WorkspaceMember).where(
            WorkspaceMember.workspace_id == workspace_id,
            WorkspaceMember.user_id == current_user.id,
        )
    )
    membership = result.scalar_one_or_none()
    if membership is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have access to this workspace",
        )
    return membership


async def require_workspace_admin(
    membership: WorkspaceMember = Depends(require_workspace_member),
) -> WorkspaceMember:
    if membership.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Workspace admin permissions required",
        )
    return membership
