import html
import logging

import httpx

from app.config import settings

logger = logging.getLogger(__name__)

BREVO_SMTP_URL = "https://api.brevo.com/v3/smtp/email"


async def _send_brevo_email(
    to_email: str,
    subject: str,
    html_content: str,
    text_content: str,
) -> None:
    """Send an email via Brevo. Skips cleanly if unconfigured."""
    if settings.EMAIL_PROVIDER.strip().lower() != "brevo":
        logger.warning("Unsupported EMAIL_PROVIDER=%s; skipping email.", settings.EMAIL_PROVIDER)
        return

    if not settings.BREVO_API_KEY or not settings.EMAIL_FROM:
        logger.warning("BREVO_API_KEY or EMAIL_FROM not configured; skipping email.")
        return

    payload = {
        "sender": {
            "name": settings.EMAIL_FROM_NAME or "BugSnap",
            "email": settings.EMAIL_FROM,
        },
        "to": [{"email": to_email}],
        "subject": subject,
        "htmlContent": html_content,
        "textContent": text_content,
    }
    reply_to = settings.EMAIL_REPLY_TO.strip()
    if reply_to:
        payload["replyTo"] = {"email": reply_to}

    async with httpx.AsyncClient(timeout=6.0) as client:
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


async def send_password_reset_email(to_email: str, reset_url: str) -> None:
    """Send a password reset email via Brevo. Skips cleanly if unconfigured."""
    await _send_brevo_email(
        to_email=to_email,
        subject="Reset your BugSnap password",
        html_content=(
            "<p>We received a request to reset your BugSnap password.</p>"
            f'<p><a href="{reset_url}">Reset your password</a></p>'
            "<p>This link expires in 30 minutes. If you did not request this, you can safely ignore this email.</p>"
        ),
        text_content=(
            "We received a request to reset your BugSnap password.\n\n"
            f"Reset your password: {reset_url}\n\n"
            "This link expires in 30 minutes. If you did not request this, you can safely ignore this email."
        ),
    )


async def send_welcome_email(to_email: str, user_name: str | None = None) -> None:
    """Send a welcome email to a newly registered user via Brevo."""
    greeting_name = user_name.strip() if user_name and user_name.strip() else "there"
    escaped_greeting_name = html.escape(greeting_name)
    dashboard_url = (settings.FRONTEND_URL or "https://bugsnap-flow.vercel.app").rstrip("/")
    issues_url = "https://github.com/aaditya-1100/Bugsnap/issues"

    await _send_brevo_email(
        to_email=to_email,
        subject="Welcome to BugSnap",
        html_content=(
            f"<p>Hi {escaped_greeting_name},</p>"
            "<p>Welcome to <strong>BugSnap</strong>! We're glad to have you on board.</p>"
            "<p>With BugSnap, you can capture annotated screenshots or tab recordings complete with "
            "console and network telemetry, and turn them into clean, actionable GitHub issues in seconds.</p>"
            f'<p><a href="{dashboard_url}">Open your BugSnap dashboard</a> to get started.</p>'
            f'<p>Have feedback or spotted a bug? Reply directly to this email or <a href="{issues_url}">open an issue</a>—we\'d love to hear from you.</p>'
            "<p>— The BugSnap Team</p>"
        ),
        text_content=(
            f"Hi {greeting_name},\n\n"
            "Welcome to BugSnap! We're glad to have you on board.\n\n"
            "With BugSnap, you can capture annotated screenshots or tab recordings complete with "
            "console and network telemetry, and turn them into clean, actionable GitHub issues in seconds.\n\n"
            f"Open your BugSnap dashboard to get started: {dashboard_url}\n\n"
            f"Have feedback or spotted a bug? Reply directly to this email or open an issue ({issues_url})—we'd love to hear from you.\n\n"
            "— The BugSnap Team"
        ),
    )
