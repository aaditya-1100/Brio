import re
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.database import Base, engine
from app.models import *  # noqa: F401, F403
from app.routers import (
    ai,
    attachments,
    auth,
    comments,
    github,
    health,
    projects,
    reports,
    workspaces,
)


@asynccontextmanager
async def lifespan(_: FastAPI):
    # Ensure tables exist in local SQLite dev mode; production uses Alembic migrations.
    if settings.DATABASE_URL.startswith("sqlite"):
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
    yield
    await engine.dispose()


app = FastAPI(
    title="BugSnap API",
    description="Backend REST API for BugSnap visual bug reporting SaaS",
    version="0.1.0",
    lifespan=lifespan,
)


def _build_extension_origin_regex() -> str | None:
    ext_ids = settings.allowed_extension_ids_list
    if ext_ids:
        escaped = "|".join(re.escape(ext_id) for ext_id in ext_ids)
        return rf"^chrome-extension://({escaped})$"
    if settings.ENVIRONMENT.strip().lower() == "production":
        return None
    return r"^chrome-extension://.*"


app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_origin_regex=_build_extension_origin_regex(),
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-CSRF-Token"],
)


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    response.headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
    response.headers.setdefault(
        "Content-Security-Policy",
        "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
    )
    if (
        request.url.scheme == "https"
        or request.headers.get("x-forwarded-proto", "").lower() == "https"
    ):
        response.headers.setdefault(
            "Strict-Transport-Security", "max-age=31536000; includeSubDomains"
        )
    return response


app.include_router(health.router)
app.include_router(auth.router)
app.include_router(workspaces.router)
app.include_router(projects.router)
app.include_router(reports.router)
app.include_router(attachments.router)
app.include_router(comments.router)
app.include_router(ai.router)
app.include_router(github.router)
