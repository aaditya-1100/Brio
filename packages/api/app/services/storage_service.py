import base64
import hashlib
import hmac
import io
import json
import os
import re
import time
import uuid
from pathlib import Path

import httpx
from fastapi import HTTPException, UploadFile, status
from PIL import Image, ImageOps, UnidentifiedImageError

from app.config import settings

ALLOWED_IMAGE_TYPES = {
    "image/webp": (".webp", "WEBP"),
    "image/png": (".png", "PNG"),
    "image/jpeg": (".jpg", "JPEG"),
}
MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024  # 5 MB
LOCAL_UPLOAD_DIR = Path("uploads").resolve()
SUPABASE_BUCKET = "bugsnap-attachments"


def _has_valid_magic_bytes(data: bytes, content_type: str) -> bool:
    if content_type == "image/png":
        return data.startswith(b"\x89PNG\r\n\x1a\n")
    if content_type == "image/jpeg":
        return data.startswith(b"\xff\xd8\xff")
    if content_type == "image/webp":
        return len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP"
    return False


def _reencode_strip_exif(data: bytes, content_type: str) -> bytes:
    if not _has_valid_magic_bytes(data, content_type):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File content does not match declared image type.",
        )

    _, pil_format = ALLOWED_IMAGE_TYPES[content_type]
    try:
        with Image.open(io.BytesIO(data)) as img:
            img = ImageOps.exif_transpose(img)
            if pil_format == "JPEG" and img.mode not in ("RGB", "L"):
                img = img.convert("RGB")
            elif pil_format in ("PNG", "WEBP") and img.mode == "P":
                img = img.convert("RGBA")

            out = io.BytesIO()
            save_kwargs: dict = {}
            if pil_format == "JPEG":
                save_kwargs["quality"] = 90
            elif pil_format == "WEBP":
                save_kwargs["quality"] = 90
            img.save(out, format=pil_format, **save_kwargs)
            return out.getvalue()
    except HTTPException:
        raise
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or corrupted image file.",
        ) from exc


def sanitize_filename(filename: str | None, fallback_ext: str = ".webp") -> str:
    if not filename:
        return f"screenshot{fallback_ext}"
    base = Path(filename.replace("\\", "/")).name
    base = re.sub(r"[\x00-\x1f\x7f]", "", base)
    base = re.sub(r"[^A-Za-z0-9._\- ]", "_", base).strip(" .")
    if not base:
        return f"screenshot{fallback_ext}"
    return base[:200]


async def save_attachment(
    workspace_id: str,
    report_id: str,
    file: UploadFile,
) -> tuple[str, str, str, int, str]:
    """Validate, re-encode (strip EXIF), and store an uploaded screenshot.

    Uses private Supabase Storage when configured; falls back to local disk in dev.
    Returns (storage_key, bucket, content_type, file_size, sanitized_file_name).
    """
    content_type = (file.content_type or "").lower().split(";")[0].strip()
    if content_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported file type '{content_type}'. Allowed: WebP, PNG, JPEG.",
        )

    raw_data = await file.read()
    if len(raw_data) == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty.",
        )
    if len(raw_data) > MAX_FILE_SIZE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail="File exceeds maximum allowed size of 5 MB.",
        )

    clean_data = _reencode_strip_exif(raw_data, content_type)
    file_size = len(clean_data)
    if file_size > MAX_FILE_SIZE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail="File exceeds maximum allowed size of 5 MB.",
        )

    ext, _ = ALLOWED_IMAGE_TYPES[content_type]
    clean_name = sanitize_filename(file.filename, fallback_ext=ext)
    storage_key = f"{workspace_id}/{report_id}/{uuid.uuid4().hex}{ext}"

    if settings.SUPABASE_URL and settings.SUPABASE_SERVICE_ROLE_KEY:
        upload_url = f"{settings.SUPABASE_URL.rstrip('/')}/storage/v1/object/{SUPABASE_BUCKET}/{storage_key}"
        headers = {
            "Authorization": f"Bearer {settings.SUPABASE_SERVICE_ROLE_KEY}",
            "apikey": settings.SUPABASE_SERVICE_ROLE_KEY,
            "Content-Type": content_type,
        }
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.post(upload_url, content=clean_data, headers=headers)
            if resp.status_code not in (200, 201):
                raise HTTPException(
                    status_code=status.HTTP_502_BAD_GATEWAY,
                    detail="Failed to upload attachment to storage.",
                )
        return storage_key, SUPABASE_BUCKET, content_type, file_size, clean_name

    # Local dev storage fallback
    target_path = (LOCAL_UPLOAD_DIR / storage_key).resolve()
    if not target_path.is_relative_to(LOCAL_UPLOAD_DIR):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid file path.")
    os.makedirs(target_path.parent, exist_ok=True)
    target_path.write_bytes(clean_data)
    return storage_key, "local", content_type, file_size, clean_name


def sign_local_attachment_token(storage_key: str, expires_in: int) -> str:
    payload = {"k": storage_key, "exp": int(time.time()) + max(1, expires_in)}
    payload_bytes = json.dumps(payload, separators=(",", ":")).encode("utf-8")
    payload_b64 = base64.urlsafe_b64encode(payload_bytes).decode("ascii").rstrip("=")
    sig = hmac.new(
        f"signed-attachment:{settings.SECRET_KEY}".encode("utf-8"),
        payload_b64.encode("ascii"),
        hashlib.sha256,
    ).hexdigest()
    return f"{payload_b64}.{sig}"


def verify_local_attachment_token(token: str) -> str:
    try:
        payload_b64, sig = token.split(".", 1)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Invalid signed URL.") from exc

    expected_sig = hmac.new(
        f"signed-attachment:{settings.SECRET_KEY}".encode("utf-8"),
        payload_b64.encode("ascii"),
        hashlib.sha256,
    ).hexdigest()
    if not hmac.compare_digest(sig, expected_sig):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Invalid signed URL.")

    try:
        padded = payload_b64 + "=" * (-len(payload_b64) % 4)
        data = json.loads(base64.urlsafe_b64decode(padded.encode("ascii")).decode("utf-8"))
        storage_key = str(data["k"])
        exp = int(data["exp"])
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Invalid signed URL.") from exc

    if int(time.time()) >= exp:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Signed URL has expired.")

    return storage_key


async def create_signed_url(
    storage_key: str | None,
    bucket: str | None = None,
    file_path: str | None = None,
    expires_in: int | None = None,
) -> str:
    expiry = expires_in if expires_in is not None else settings.SIGNED_URL_EXPIRY_SECONDS
    key = storage_key
    if not key and file_path:
        if file_path.startswith("/api/attachments/files/"):
            key = file_path.removeprefix("/api/attachments/files/")
        elif f"/object/public/{SUPABASE_BUCKET}/" in file_path:
            key = file_path.split(f"/object/public/{SUPABASE_BUCKET}/", 1)[1]
        elif not file_path.startswith("http"):
            key = file_path

    if not key:
        return ""

    if (bucket == SUPABASE_BUCKET or (bucket != "local" and settings.SUPABASE_URL and settings.SUPABASE_SERVICE_ROLE_KEY)):
        if settings.SUPABASE_URL and settings.SUPABASE_SERVICE_ROLE_KEY:
            sign_url = f"{settings.SUPABASE_URL.rstrip('/')}/storage/v1/object/sign/{SUPABASE_BUCKET}/{key}"
            headers = {
                "Authorization": f"Bearer {settings.SUPABASE_SERVICE_ROLE_KEY}",
                "apikey": settings.SUPABASE_SERVICE_ROLE_KEY,
                "Content-Type": "application/json",
            }
            try:
                async with httpx.AsyncClient(timeout=10.0) as client:
                    resp = await client.post(sign_url, json={"expiresIn": expiry}, headers=headers)
                    if resp.status_code == 200:
                        signed_path = resp.json().get("signedURL", "")
                        if signed_path.startswith("http"):
                            return signed_path
                        return f"{settings.SUPABASE_URL.rstrip('/')}/storage/v1/{signed_path.lstrip('/')}"
            except httpx.HTTPError:
                return ""
            return ""

    token = sign_local_attachment_token(key, expires_in=expiry)
    return f"/api/attachments/signed/{token}"


async def delete_stored_object(
    storage_key: str | None,
    bucket: str | None = None,
    file_path: str | None = None,
) -> None:
    key = storage_key
    if not key and file_path:
        if file_path.startswith("/api/attachments/files/"):
            key = file_path.removeprefix("/api/attachments/files/")
        elif f"/object/public/{SUPABASE_BUCKET}/" in file_path:
            key = file_path.split(f"/object/public/{SUPABASE_BUCKET}/", 1)[1]
        elif not file_path.startswith("http"):
            key = file_path

    if not key:
        return

    if bucket == SUPABASE_BUCKET or (bucket != "local" and settings.SUPABASE_URL and settings.SUPABASE_SERVICE_ROLE_KEY):
        if settings.SUPABASE_URL and settings.SUPABASE_SERVICE_ROLE_KEY:
            del_url = f"{settings.SUPABASE_URL.rstrip('/')}/storage/v1/object/{SUPABASE_BUCKET}/{key}"
            headers = {
                "Authorization": f"Bearer {settings.SUPABASE_SERVICE_ROLE_KEY}",
                "apikey": settings.SUPABASE_SERVICE_ROLE_KEY,
            }
            try:
                async with httpx.AsyncClient(timeout=10.0) as client:
                    await client.delete(del_url, headers=headers)
            except httpx.HTTPError:
                pass
        return

    target_path = (LOCAL_UPLOAD_DIR / key).resolve()
    if target_path.is_relative_to(LOCAL_UPLOAD_DIR) and target_path.is_file():
        try:
            target_path.unlink()
        except OSError:
            pass


async def _create_supabase_signed_upload_url(bucket: str, storage_key: str) -> str:
    if not (settings.SUPABASE_URL and settings.SUPABASE_SERVICE_ROLE_KEY):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Supabase Storage is not configured for video uploads.",
        )
    base_url = settings.SUPABASE_URL.rstrip("/")
    sign_url = f"{base_url}/storage/v1/object/upload/sign/{bucket}/{storage_key}"
    headers = {
        "Authorization": f"Bearer {settings.SUPABASE_SERVICE_ROLE_KEY}",
        "apikey": settings.SUPABASE_SERVICE_ROLE_KEY,
        "Content-Type": "application/json",
    }
    async with httpx.AsyncClient(timeout=15.0) as client:
        resp = await client.post(sign_url, json={}, headers=headers)
        if resp.status_code not in (200, 201):
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Failed to create signed upload URL in Supabase Storage.",
            )
        data = resp.json()
        signed_path = data.get("url") or data.get("signedURL") or ""
        if not signed_path:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Supabase Storage returned an empty signed upload URL.",
            )
        if signed_path.startswith("http"):
            return signed_path
        if signed_path.startswith("/storage/v1"):
            return f"{base_url}{signed_path}"
        return f"{base_url}/storage/v1/{signed_path.lstrip('/')}"


async def create_recording_upload_urls(user_id: str) -> dict[str, str]:
    bucket = settings.SUPABASE_RECORDINGS_BUCKET or "bugsnap-recordings"
    clip_id = uuid.uuid4().hex
    storage_key_video = f"{user_id}/{clip_id}.webm"
    storage_key_poster = f"{user_id}/{clip_id}-poster.png"

    video_upload_url = await _create_supabase_signed_upload_url(bucket, storage_key_video)
    poster_upload_url = await _create_supabase_signed_upload_url(bucket, storage_key_poster)

    base_url = settings.SUPABASE_URL.rstrip("/")
    return {
        "storage_key_video": storage_key_video,
        "video_upload_url": video_upload_url,
        "video_public_url": f"{base_url}/storage/v1/object/public/{bucket}/{storage_key_video}",
        "storage_key_poster": storage_key_poster,
        "poster_upload_url": poster_upload_url,
        "poster_public_url": f"{base_url}/storage/v1/object/public/{bucket}/{storage_key_poster}",
    }


async def resolve_recording_media_url(url_or_key: str | None, expires_in: int | None = None) -> str | None:
    if not url_or_key:
        return None
    bucket = settings.SUPABASE_RECORDINGS_BUCKET or "bugsnap-recordings"
    key: str | None = None
    if f"/object/public/{bucket}/" in url_or_key:
        key = url_or_key.split(f"/object/public/{bucket}/", 1)[1]
    elif f"/object/sign/{bucket}/" in url_or_key:
        key = url_or_key.split(f"/object/sign/{bucket}/", 1)[1].split("?", 1)[0]
    elif not url_or_key.startswith("http"):
        key = url_or_key.lstrip("/")

    if not key or not (settings.SUPABASE_URL and settings.SUPABASE_SERVICE_ROLE_KEY):
        return url_or_key

    expiry = expires_in if expires_in is not None else max(settings.SIGNED_URL_EXPIRY_SECONDS, 3600)
    base_url = settings.SUPABASE_URL.rstrip("/")
    sign_url = f"{base_url}/storage/v1/object/sign/{bucket}/{key}"
    headers = {
        "Authorization": f"Bearer {settings.SUPABASE_SERVICE_ROLE_KEY}",
        "apikey": settings.SUPABASE_SERVICE_ROLE_KEY,
        "Content-Type": "application/json",
    }
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(sign_url, json={"expiresIn": expiry}, headers=headers)
            if resp.status_code == 200:
                signed_path = resp.json().get("signedURL", "")
                if signed_path.startswith("http"):
                    return signed_path
                if signed_path:
                    return f"{base_url}/storage/v1/{signed_path.lstrip('/')}"
    except httpx.HTTPError:
        pass
    return url_or_key
