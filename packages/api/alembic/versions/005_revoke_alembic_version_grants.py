"""Revoke unnecessary REFERENCES, TRIGGER, TRUNCATE grants on alembic_version.

Revision ID: 005_revoke_alembic_version_grants
Revises: 004_user_consents
Create Date: 2026-12-02
"""
from typing import Sequence, Union

from alembic import op

revision: str = "005_revoke_alembic_version_grants"
down_revision: Union[str, None] = "004_user_consents"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

ROLES = ("anon", "authenticated")


def _exec_for_roles(statement_template: str) -> None:
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return

    for role in ROLES:
        stmt = statement_template.format(role=role)
        op.execute(
            f"""
            DO $$
            BEGIN
                IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '{role}') THEN
                    {stmt}
                END IF;
            END
            $$;
            """
        )


def upgrade() -> None:
    _exec_for_roles(
        "REVOKE REFERENCES, TRIGGER, TRUNCATE ON TABLE public.alembic_version FROM {role};"
    )


def downgrade() -> None:
    _exec_for_roles(
        "GRANT REFERENCES, TRIGGER, TRUNCATE ON TABLE public.alembic_version TO {role};"
    )
