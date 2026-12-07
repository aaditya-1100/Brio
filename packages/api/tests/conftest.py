import asyncio
import os

# Force isolated test database BEFORE importing app.database/app.config
os.environ["BUGSNAP_TESTING"] = "1"
os.environ["DATABASE_URL"] = "sqlite+aiosqlite:///./test_bugsnap.db"

import pytest

import app.models  # noqa: F401, E402
from app.config import settings  # noqa: E402
from app.database import Base, engine  # noqa: E402

assert settings.async_database_url.startswith("sqlite"), f"Refusing to run pytest against non-SQLite DB: {settings.async_database_url}"


def assert_sqlite_test_engine(target_engine) -> None:
    """Refuse destructive operations unless running against an isolated SQLite test DB."""
    if os.environ.get("BUGSNAP_TESTING") != "1" or not str(target_engine.url).startswith("sqlite"):
        raise RuntimeError(
            f"Refusing to drop tables on non-SQLite or non-test engine: {target_engine.url}"
        )


@pytest.fixture(scope="function", autouse=True)
def init_test_db():
    """Ensure all SQLAlchemy tables exist in the SQLite test DB before each test."""
    async def _ensure() -> None:
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)

    asyncio.run(_ensure())
    yield
