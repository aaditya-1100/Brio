import asyncio
import os

# Force isolated test database BEFORE importing app.database/app.config
os.environ["DATABASE_URL"] = "sqlite+aiosqlite:///./test_bugsnap.db"

import pytest

import app.models  # noqa: F401, E402
from app.database import Base, engine  # noqa: E402


@pytest.fixture(scope="function", autouse=True)
def init_test_db():
    """Ensure all SQLAlchemy tables exist in the SQLite test DB before each test."""
    async def _ensure() -> None:
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)

    asyncio.run(_ensure())
    yield
