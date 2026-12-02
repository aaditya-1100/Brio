from pathlib import Path

from alembic.config import Config
from sqlalchemy import pool
from sqlalchemy.engine import make_url
from sqlalchemy.ext.asyncio import async_engine_from_config

from app.config import Settings


def test_alembic_config_preserves_percent_encoded_password():
    """Percent-encoded passwords (%40, %25) must survive Alembic ConfigParser and SQLAlchemy URL parsing."""
    dummy_raw_url = (
        "postgresql://postgres.dummyproj:p%40ss%25word"
        "@aws-0-us-east-1.pooler.supabase.com:5432/postgres"
    )
    cfg_settings = Settings(ENVIRONMENT="development", DATABASE_URL=dummy_raw_url)
    expected_async_url = (
        "postgresql+asyncpg://postgres.dummyproj:p%40ss%25word"
        "@aws-0-us-east-1.pooler.supabase.com:5432/postgres"
    )
    assert cfg_settings.async_database_url == expected_async_url

    alembic_ini = Path(__file__).resolve().parents[1] / "alembic.ini"
    alembic_cfg = Config(str(alembic_ini))
    alembic_cfg.set_main_option(
        "sqlalchemy.url",
        cfg_settings.async_database_url.replace("%", "%%"),
    )

    retrieved_url = alembic_cfg.get_main_option("sqlalchemy.url")
    assert retrieved_url == expected_async_url

    parsed = make_url(retrieved_url)
    assert parsed.drivername == "postgresql+asyncpg"
    assert parsed.username == "postgres.dummyproj"
    assert parsed.password == "p@ss%word"

    engine = async_engine_from_config(
        alembic_cfg.get_section(alembic_cfg.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )
    assert engine.url.password == "p@ss%word"
    assert engine.url.drivername == "postgresql+asyncpg"


def test_alembic_env_escapes_percent_for_set_main_option():
    """Verify alembic/env.py escapes '%' only when passing sqlalchemy.url to ConfigParser."""
    env_py = Path(__file__).resolve().parents[1] / "alembic" / "env.py"
    source = env_py.read_text(encoding="utf-8")
    assert 'settings.async_database_url.replace("%", "%%")' in source
