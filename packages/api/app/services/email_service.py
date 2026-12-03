import logging

import httpx

from app.config import settings

logger = logging.getLogger(__name__)

BREVO_SMTP_URL = "https://api.brevo.com/v3/smtp/email"


async def send_password_reset_email(to_email: str, reset_url: str) -> None:
    """Send a password reset email via Brevo. Skips cleanly if unconfigured."""
    if settings.EMAIL_PROVIDER.strip().lower() != "brevo":
        logger.warning("Unsupported EMAIL_PROVIDER=%s; skipping password reset email.", settings.EMAIL_PROVIDER)
        return

    if not settings.BREVO_API_KEY or not settings.EMAIL_FROM:
        logger.warning("BREVO_API_KEY or EMAIL_FROM not configured; skipping password reset email.")
        return

    payload = {
        "sender": {
            "name": settings.EMAIL_FROM_NAME or "BugSnap",
            "email": settings.EMAIL_FROM,
        },
        "to": [{"email": to_email}],
        "subject": "Reset your BugSnap password",
        "htmlContent": (
            "<p>We received a request to reset your BugSnap password.</p>"
            f'<p><a href="{reset_url}">Reset your password</a></p>'
            "<p>This link expires in 30 minutes. If you did not request this, you can safely ignore this email.</p>"
        ),
        "textContent": (
            "We received a request to reset your BugSnap password.\n\n"
            f"Reset your password: {reset_url}\n\n"
            "This link expires in 30 minutes. If you did not request this, you can safely ignore this email."
        ),
    }

    async with httpx.AsyncClient(timeout=10.0) as client:
        resp = await client.post(
            BREVO_SMTP_URL,
            headers={
                "api-key": settings.BREVO_API_KEY,
                "content-type": "application/json",
                "accept": "application/json",
            },
            json=payload,
        )
        resp.raise_for_status()
