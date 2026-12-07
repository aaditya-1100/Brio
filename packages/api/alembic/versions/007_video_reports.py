"""Add video report columns to reports table.

Revision ID: 007_video_reports
Revises: 006_password_reset_tokens
Create Date: 2026-12-05
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "007_video_reports"
down_revision: Union[str, None] = "006_password_reset_tokens"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "reports",
        sa.Column("media_type", sa.String(length=20), nullable=False, server_default="screenshot"),
    )
    op.add_column("reports", sa.Column("duration_ms", sa.Integer(), nullable=True))
    op.add_column("reports", sa.Column("poster_url", sa.Text(), nullable=True))
    op.add_column("reports", sa.Column("video_url", sa.Text(), nullable=True))
    op.add_column("reports", sa.Column("telemetry", sa.JSON(), nullable=True))


def downgrade() -> None:
    op.drop_column("reports", "telemetry")
    op.drop_column("reports", "video_url")
    op.drop_column("reports", "poster_url")
    op.drop_column("reports", "duration_ms")
    op.drop_column("reports", "media_type")
