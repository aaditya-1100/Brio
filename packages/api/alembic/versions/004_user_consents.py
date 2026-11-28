"""Add user consent columns and immutable user_consents audit table.

Revision ID: 004_user_consents
Revises: 003_private_storage_and_security_columns
Create Date: 2026-11-28
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "004_user_consents"
down_revision: Union[str, None] = "003_private_storage_and_security_columns"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()

    op.add_column(
        "users",
        sa.Column("marketing_opt_in", sa.Boolean(), nullable=False, server_default=sa.false()),
    )
    op.add_column("users", sa.Column("terms_accepted_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("users", sa.Column("privacy_accepted_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("users", sa.Column("legal_policy_version", sa.String(50), nullable=True))

    op.create_table(
        "user_consents",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column(
            "user_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("consent_type", sa.String(50), nullable=False),
        sa.Column("policy_version", sa.String(50), nullable=False),
        sa.Column("accepted", sa.Boolean(), nullable=False),
        sa.Column("ip_address", sa.String(128), nullable=True),
        sa.Column("user_agent", sa.String(512), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_user_consents_user_id", "user_consents", ["user_id"])
    op.create_index(
        "ix_user_consents_user_type_created",
        "user_consents",
        ["user_id", "consent_type", "created_at"],
    )

    if bind.dialect.name == "postgresql":
        op.execute("ALTER TABLE public.user_consents ENABLE ROW LEVEL SECURITY;")
        op.execute("REVOKE ALL, REFERENCES, TRIGGER, TRUNCATE ON TABLE public.user_consents FROM PUBLIC;")


def downgrade() -> None:
    op.drop_index("ix_user_consents_user_type_created", table_name="user_consents")
    op.drop_index("ix_user_consents_user_id", table_name="user_consents")
    op.drop_table("user_consents")
    op.drop_column("users", "legal_policy_version")
    op.drop_column("users", "privacy_accepted_at")
    op.drop_column("users", "terms_accepted_at")
    op.drop_column("users", "marketing_opt_in")
