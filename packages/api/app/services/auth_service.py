import uuid
from datetime import datetime, timedelta, timezone
from uuid import UUID

from jose import JWTError, jwt
from passlib.context import CryptContext
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.models.revoked_token import RevokedToken
from app.models.user import User
from app.models.user_consent import UserConsent
from app.schemas.auth import LEGAL_POLICY_VERSION

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

JWT_ISSUER = "bugsnap-api"
JWT_AUDIENCE = "bugsnap-client"


def hash_password(password: str) -> str:
    return pwd_context.hash(password)


def verify_password(plain_password: str, hashed_password: str | None) -> bool:
    if not hashed_password:
        return False
    return pwd_context.verify(plain_password, hashed_password)


def create_access_token(user_id: UUID, email: str, token_version: int = 0) -> str:
    now = datetime.now(timezone.utc)
    expire = now + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    payload = {
        "sub": str(user_id),
        "email": email,
        "tv": token_version,
        "jti": str(uuid.uuid4()),
        "iss": JWT_ISSUER,
        "aud": JWT_AUDIENCE,
        "iat": now,
        "exp": expire,
    }
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=settings.ALGORITHM)


def decode_access_token(token: str) -> dict | None:
    try:
        return jwt.decode(
            token,
            settings.SECRET_KEY,
            algorithms=[settings.ALGORITHM],
            issuer=JWT_ISSUER,
            audience=JWT_AUDIENCE,
        )
    except JWTError:
        return None


async def is_token_revoked(db: AsyncSession, jti: str | None) -> bool:
    if not jti:
        return False
    res = await db.execute(select(RevokedToken.jti).where(RevokedToken.jti == jti))
    return res.scalar_one_or_none() is not None


async def revoke_token(db: AsyncSession, jti: str, expires_at: datetime) -> None:
    existing = await db.execute(select(RevokedToken).where(RevokedToken.jti == jti))
    if existing.scalar_one_or_none() is None:
        db.add(RevokedToken(jti=jti, expires_at=expires_at))
        await db.flush()


async def get_user_by_email(db: AsyncSession, email: str) -> User | None:
    result = await db.execute(select(User).where(User.email == email.lower().strip()))
    return result.scalar_one_or_none()


async def get_user_by_id(db: AsyncSession, user_id: UUID) -> User | None:
    result = await db.execute(select(User).where(User.id == user_id))
    return result.scalar_one_or_none()


async def record_consent(
    db: AsyncSession,
    *,
    user_id: UUID,
    consent_type: str,
    accepted: bool,
    policy_version: str = LEGAL_POLICY_VERSION,
    ip_address: str | None = None,
    user_agent: str | None = None,
) -> UserConsent:
    consent = UserConsent(
        user_id=user_id,
        consent_type=consent_type,
        policy_version=policy_version,
        accepted=accepted,
        ip_address=ip_address[:128] if ip_address else None,
        user_agent=user_agent[:512] if user_agent else None,
    )
    db.add(consent)
    await db.flush()
    return consent


async def get_user_consents(db: AsyncSession, user_id: UUID) -> list[UserConsent]:
    result = await db.execute(
        select(UserConsent)
        .where(UserConsent.user_id == user_id)
        .order_by(UserConsent.created_at.desc())
    )
    return list(result.scalars().all())


async def create_user(
    db: AsyncSession,
    email: str,
    password: str,
    full_name: str | None = None,
    *,
    terms_accepted: bool = True,
    privacy_accepted: bool = True,
    marketing_opt_in: bool = False,
    policy_version: str = LEGAL_POLICY_VERSION,
    ip_address: str | None = None,
    user_agent: str | None = None,
) -> User:
    now = datetime.now(timezone.utc)
    user = User(
        email=email.lower().strip(),
        full_name=full_name.strip() if full_name else None,
        hashed_password=hash_password(password),
        marketing_opt_in=marketing_opt_in,
        terms_accepted_at=now if terms_accepted else None,
        privacy_accepted_at=now if privacy_accepted else None,
        legal_policy_version=policy_version,
    )
    db.add(user)
    await db.flush()
    await db.refresh(user)

    for consent_type, accepted in (
        ("terms", terms_accepted),
        ("privacy", privacy_accepted),
        ("marketing", marketing_opt_in),
    ):
        await record_consent(
            db,
            user_id=user.id,
            consent_type=consent_type,
            accepted=accepted,
            policy_version=policy_version,
            ip_address=ip_address,
            user_agent=user_agent,
        )

    return user


async def get_or_create_google_user(
    db: AsyncSession,
    *,
    google_id: str,
    email: str,
    full_name: str | None = None,
    avatar_url: str | None = None,
    ip_address: str | None = None,
    user_agent: str | None = None,
) -> tuple[User, bool]:
    normalized_email = email.lower().strip()

    res = await db.execute(select(User).where(User.google_id == google_id))
    user = res.scalar_one_or_none()
    if user is not None:
        if avatar_url and not user.avatar_url:
            user.avatar_url = avatar_url
        if full_name and not user.full_name:
            user.full_name = full_name.strip()
        await db.flush()
        return user, False

    user = await get_user_by_email(db, normalized_email)
    if user is not None:
        user.google_id = google_id
        if avatar_url and not user.avatar_url:
            user.avatar_url = avatar_url
        if full_name and not user.full_name:
            user.full_name = full_name.strip()
        await db.flush()
        return user, False

    now = datetime.now(timezone.utc)
    user = User(
        email=normalized_email,
        full_name=full_name.strip() if full_name else None,
        avatar_url=avatar_url,
        hashed_password=None,
        google_id=google_id,
        auth_provider="google",
        marketing_opt_in=False,
        terms_accepted_at=now,
        privacy_accepted_at=now,
        legal_policy_version=LEGAL_POLICY_VERSION,
    )
    db.add(user)
    await db.flush()
    await db.refresh(user)

    for consent_type, accepted in (
        ("terms", True),
        ("privacy", True),
        ("marketing", False),
    ):
        await record_consent(
            db,
            user_id=user.id,
            consent_type=consent_type,
            accepted=accepted,
            policy_version=LEGAL_POLICY_VERSION,
            ip_address=ip_address,
            user_agent=user_agent,
        )

    return user, True
