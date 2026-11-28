import time
from collections import defaultdict, deque

from fastapi import HTTPException, Request, status


class SlidingWindowRateLimiter:
    """Simple in-memory sliding-window rate limiter per client IP + route group."""

    def __init__(self, max_requests: int, window_seconds: int) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    def check(self, key: str) -> None:
        now = time.monotonic()
        cutoff = now - self.window_seconds
        bucket = self._hits[key]
        while bucket and bucket[0] < cutoff:
            bucket.popleft()
        if len(bucket) >= self.max_requests:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many requests. Please slow down and try again shortly.",
            )
        bucket.append(now)


auth_limiter = SlidingWindowRateLimiter(max_requests=20, window_seconds=60)
ai_limiter = SlidingWindowRateLimiter(max_requests=15, window_seconds=60)
share_limiter = SlidingWindowRateLimiter(max_requests=60, window_seconds=60)
upload_limiter = SlidingWindowRateLimiter(max_requests=30, window_seconds=60)
comment_limiter = SlidingWindowRateLimiter(max_requests=30, window_seconds=60)
report_limiter = SlidingWindowRateLimiter(max_requests=60, window_seconds=60)
github_limiter = SlidingWindowRateLimiter(max_requests=30, window_seconds=60)


def _get_client_ip(request: Request) -> str:
    forwarded_for = request.headers.get("x-forwarded-for")
    if forwarded_for:
        first_ip = forwarded_for.split(",")[0].strip()
        if first_ip:
            return first_ip
    return request.client.host if request.client else "unknown"


async def rate_limit_auth(request: Request) -> None:
    auth_limiter.check(f"auth:{_get_client_ip(request)}")


async def rate_limit_ai(request: Request) -> None:
    ai_limiter.check(f"ai:{_get_client_ip(request)}")


async def rate_limit_share(request: Request) -> None:
    share_limiter.check(f"share:{_get_client_ip(request)}")


async def rate_limit_upload(request: Request) -> None:
    upload_limiter.check(f"upload:{_get_client_ip(request)}")


async def rate_limit_comment(request: Request) -> None:
    comment_limiter.check(f"comment:{_get_client_ip(request)}")


async def rate_limit_report(request: Request) -> None:
    report_limiter.check(f"report:{_get_client_ip(request)}")


async def rate_limit_github(request: Request) -> None:
    github_limiter.check(f"github:{_get_client_ip(request)}")
