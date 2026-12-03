import re
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

SENSITIVE_QUERY_PARAMS = {
    "token",
    "access_token",
    "refresh_token",
    "id_token",
    "code",
    "key",
    "api_key",
    "apikey",
    "password",
    "passwd",
    "pwd",
    "secret",
    "auth",
    "session",
    "session_id",
    "sid",
    "sig",
    "signature",
    "jwt",
    "bearer",
    "credential",
    "x-amz-signature",
    "x-amz-credential",
    "x-amz-security-token",
    "x-goog-signature",
    "x-goog-credential",
}

_SECRET_PATTERNS: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"Bearer\s+[A-Za-z0-9\-._~+/]+=*", re.IGNORECASE), "Bearer [REDACTED]"),
    (re.compile(r"\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b"), "[REDACTED_JWT]"),
    (re.compile(r"\bsk-[A-Za-z0-9_-]{16,}\b"), "[REDACTED_API_KEY]"),
    (re.compile(r"\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9_]{16,}\b"), "[REDACTED_GH_TOKEN]"),
    (re.compile(r"\bAIza[0-9A-Za-z\-_]{20,}\b"), "[REDACTED_GOOGLE_KEY]"),
    (re.compile(r"\bAKIA[0-9A-Z]{16}\b"), "[REDACTED_AWS_KEY]"),
    (
        re.compile(
            r"(?i)\b(password|passwd|secret|api_key|apikey|access_token|refresh_token|auth_token)\s*[:=]\s*['\"]?([^\s'\",;]+)['\"]?"
        ),
        r"\1=[REDACTED]",
    ),
]


_SCRIPT_TAG_RE = re.compile(r"<\s*/?\s*script\b[^>]*>", re.IGNORECASE)
_EVENT_HANDLER_RE = re.compile(r"\bon\w+\s*=", re.IGNORECASE)


def strip_xss(value: str | None) -> str | None:
    """Strip <script> tags and inline event handlers from user-supplied text."""
    if not value:
        return value
    cleaned = _SCRIPT_TAG_RE.sub("", value)
    cleaned = _EVENT_HANDLER_RE.sub("", cleaned)
    return cleaned


def sanitize_url(url: str | None) -> str | None:
    if not url:
        return url
    try:
        parts = urlsplit(url.strip())
    except ValueError:
        return None

    if parts.scheme and parts.scheme.lower() in {"javascript", "data", "vbscript"}:
        return None

    if not parts.scheme and not parts.netloc:
        # Relative URL or malformed; still strip fragment and scrub secrets
        cleaned = url.split("#", 1)[0]
        return scrub_secrets(cleaned)

    query_pairs = parse_qsl(parts.query, keep_blank_values=True)
    filtered_pairs = [
        (k, "[REDACTED]" if k.lower() in SENSITIVE_QUERY_PARAMS else scrub_secrets(v) or "")
        for k, v in query_pairs
    ]
    new_query = urlencode(filtered_pairs, doseq=True)
    # Strip #fragment completely
    sanitized = urlunsplit((parts.scheme, parts.netloc, parts.path, new_query, ""))
    return sanitized


def scrub_secrets(text: str | None) -> str | None:
    if not text:
        return text
    result = text
    for pattern, replacement in _SECRET_PATTERNS:
        result = pattern.sub(replacement, result)
    return result


def _sanitize_value(value):
    if isinstance(value, str):
        if value.startswith(("http://", "https://")):
            return sanitize_url(value)
        return scrub_secrets(value)
    if isinstance(value, list):
        return [_sanitize_value(v) for v in value]
    if isinstance(value, dict):
        return {k: _sanitize_value(v) for k, v in value.items()}
    return value


def sanitize_console_errors(errors: list) -> list:
    if not errors:
        return []
    return [_sanitize_value(entry) for entry in errors]
