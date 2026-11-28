"""Private storage bucket hardening, security columns, and revoked tokens table.

Revision ID: 003_private_storage_and_security_columns
Revises: 002_rls_and_role_hardening
Create Date: 2026-11-28
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "003_private_storage_and_security_columns"
down_revision: Union[str, None] = "002_rls_and_role_hardening"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        op.execute(
            """
            DO $$
            DECLARE
                pol RECORD;
            BEGIN
                IF EXISTS (
                    SELECT 1 FROM information_schema.tables
                    WHERE table_schema = 'storage' AND table_name = 'buckets'
                ) THEN
                    UPDATE storage.buckets
                    SET public = false,
                        file_size_limit = 5242880,
                        allowed_mime_types = ARRAY['image/png', 'image/jpeg', 'image/webp']
                    WHERE id = 'bugsnap-attachments';
                END IF;

                IF EXISTS (
                    SELECT 1 FROM pg_tables
                    WHERE schemaname = 'storage' AND tablename = 'objects'
                ) THEN
                    FOR pol IN
                        SELECT policyname
                        FROM pg_policies
                        WHERE schemaname = 'storage'
                          AND tablename = 'objects'
                          AND cmd = 'SELECT'
                          AND (
                              qual ILIKE '%bugsnap-attachments%'
                              OR roles::text ILIKE '%anon%'
                              OR roles::text ILIKE '%public%'
                          )
                    LOOP
                        EXECUTE format('DROP POLICY IF EXISTS %I ON storage.objects', pol.policyname);
                    END LOOP;
                END IF;
            END
            $$;
            """
        )

    op.add_column("report_attachments", sa.Column("storage_key", sa.String(512), nullable=True))
    op.add_column("report_attachments", sa.Column("bucket", sa.String(128), nullable=True))

    # Backfill storage_key and bucket from existing file_path URLs/paths
    op.execute(
        """
        UPDATE report_attachments
        SET bucket = CASE
                WHEN file_path LIKE '%/bugsnap-attachments/%' THEN 'bugsnap-attachments'
                ELSE 'local'
            END,
            storage_key = CASE
                WHEN file_path LIKE '%/storage/v1/object/public/bugsnap-attachments/%'
                    THEN substr(file_path, instr(file_path, '/storage/v1/object/public/bugsnap-attachments/') + length('/storage/v1/object/public/bugsnap-attachments/'))
                WHEN file_path LIKE '/api/attachments/files/%'
                    THEN substr(file_path, length('/api/attachments/files/') + 1)
                ELSE storage_key
            END
        WHERE storage_key IS NULL;
        """
        if bind.dialect.name == "sqlite"
        else """
        UPDATE report_attachments
        SET bucket = CASE
                WHEN file_path LIKE '%/bugsnap-attachments/%' THEN 'bugsnap-attachments'
                ELSE 'local'
            END,
            storage_key = CASE
                WHEN file_path LIKE '%/storage/v1/object/public/bugsnap-attachments/%'
                    THEN split_part(file_path, '/storage/v1/object/public/bugsnap-attachments/', 2)
                WHEN file_path LIKE '/api/attachments/files/%'
                    THEN substr(file_path, length('/api/attachments/files/') + 1)
                ELSE storage_key
            END
        WHERE storage_key IS NULL;
        """
    )

    op.add_column("reports", sa.Column("share_revoked_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("reports", sa.Column("share_expires_at", sa.DateTime(timezone=True), nullable=True))

    op.create_table(
        "revoked_tokens",
        sa.Column("jti", sa.String(128), primary_key=True),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_revoked_tokens_expires_at", "revoked_tokens", ["expires_at"])

    if bind.dialect.name == "postgresql":
        op.execute("ALTER TABLE public.revoked_tokens ENABLE ROW LEVEL SECURITY;")
        op.execute("REVOKE ALL, REFERENCES, TRIGGER, TRUNCATE ON TABLE public.revoked_tokens FROM PUBLIC;")


def downgrade() -> None:
    op.drop_index("ix_revoked_tokens_expires_at", table_name="revoked_tokens")
    op.drop_table("revoked_tokens")
    op.drop_column("reports", "share_expires_at")
    op.drop_column("reports", "share_revoked_at")
    op.drop_column("report_attachments", "bucket")
    op.drop_column("report_attachments", "storage_key")
