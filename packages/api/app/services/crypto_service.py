import base64
import hashlib

from cryptography.fernet import Fernet, InvalidToken

from app.config import settings


def _get_fernet() -> Fernet:
    raw_key = settings.ENCRYPTION_KEY.strip()
    if raw_key:
        try:
            # Accept a valid Fernet key directly if provided
            key_bytes = raw_key.encode("utf-8")
            Fernet(key_bytes)
            return Fernet(key_bytes)
        except Exception:
            digest = hashlib.sha256(raw_key.encode("utf-8")).digest()
            return Fernet(base64.urlsafe_b64encode(digest))

    if settings.ENVIRONMENT.strip().lower() == "production":
        raise RuntimeError("ENCRYPTION_KEY must be configured in production.")

    # Dev/test fallback: domain-separated from JWT SECRET_KEY
    digest = hashlib.sha256(f"bugsnap-enc:{settings.SECRET_KEY}".encode("utf-8")).digest()
    return Fernet(base64.urlsafe_b64encode(digest))


def encrypt_token(token: str) -> str:
    return _get_fernet().encrypt(token.encode("utf-8")).decode("utf-8")


def decrypt_token(stored_token: str) -> str:
    try:
        return _get_fernet().decrypt(stored_token.encode("utf-8")).decode("utf-8")
    except InvalidToken as exc:
        raise ValueError("Unable to decrypt stored token.") from exc
