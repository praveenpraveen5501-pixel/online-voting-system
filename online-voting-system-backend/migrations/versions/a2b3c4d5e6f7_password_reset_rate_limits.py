"""Add persistent password-reset rate-limit buckets.

Revision ID: a2b3c4d5e6f7
Revises: 3c8047ef5b11
Create Date: 2026-12-16
"""
from alembic import op
import sqlalchemy as sa


revision = "a2b3c4d5e6f7"
down_revision = "3c8047ef5b11"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "password_reset_rate_limits",
        sa.Column("key_hash", sa.String(length=64), nullable=False),
        sa.Column("window_started_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("request_count", sa.Integer(), nullable=False),
        sa.PrimaryKeyConstraint("key_hash"),
    )
    op.create_index(
        "ix_password_reset_rate_limits_window_started_at",
        "password_reset_rate_limits",
        ["window_started_at"],
        unique=False,
    )


def downgrade():
    op.drop_index(
        "ix_password_reset_rate_limits_window_started_at",
        table_name="password_reset_rate_limits",
    )
    op.drop_table("password_reset_rate_limits")
