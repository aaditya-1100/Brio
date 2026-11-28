"""Enable RLS and harden database role privileges for all BugSnap tables.

Revision ID: 002_rls_and_role_hardening
Revises: 001_initial_schema
Create Date: 2026-11-28
"""
from typing import Sequence, Union

from alembic import op

revision: str = "002_rls_and_role_hardening"
down_revision: Union[str, None] = "001_initial_schema"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

TABLES = (
    "users",
    "workspaces",
    "github_connections",
    "projects",
    "workspace_members",
    "reports",
    "ai_usage",
    "comments",
    "report_attachments",
)


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return

    for table in TABLES:
        op.execute(f"ALTER TABLE public.{table} ENABLE ROW LEVEL SECURITY;")
        op.execute(
            f"REVOKE ALL, REFERENCES, TRIGGER, TRUNCATE ON TABLE public.{table} FROM PUBLIC;"
        )

    op.execute("REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM PUBLIC;")
    op.execute(
        "ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM PUBLIC;"
    )
    op.execute(
        "ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM PUBLIC;"
    )

    # Revoke from Supabase PostgREST roles if present in this PostgreSQL cluster.
    for role in ("anon", "authenticated"):
        table_revokes = "\n".join(
            f"REVOKE ALL, REFERENCES, TRIGGER, TRUNCATE ON TABLE public.{t} FROM {role};"
            for t in TABLES
        )
        op.execute(
            f"""
            DO $$
            BEGIN
                IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '{role}') THEN
                    {table_revokes}
                    REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM {role};
                    ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM {role};
                    ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM {role};
                END IF;
            END
            $$;
            """
        )


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return

    for table in TABLES:
        op.execute(f"ALTER TABLE public.{table} DISABLE ROW LEVEL SECURITY;")
