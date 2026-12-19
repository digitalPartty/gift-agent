"""Add coach report and web source columns; recommendations no longer reference gifts.

Revision ID: 0003_web_search_coach
Revises: 0002_llm_providers
Create Date: 2026-12-19
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0003_web_search_coach"
down_revision: str | None = "0002_llm_providers"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "conversations",
        sa.Column(
            "coach",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'{}'::jsonb"),
            nullable=False,
        ),
    )
    op.add_column("recommendations", sa.Column("source_title", sa.Text(), nullable=True))
    op.add_column("recommendations", sa.Column("source_url", sa.Text(), nullable=True))
    op.add_column("recommendations", sa.Column("source_snippet", sa.Text(), nullable=True))
    # Gift recommendations now come from web search, so gift_id is a stable key, not a FK.
    op.drop_constraint("fk_recommendations_gift_id_gifts", "recommendations", type_="foreignkey")


def downgrade() -> None:
    op.create_foreign_key(
        "fk_recommendations_gift_id_gifts",
        "recommendations",
        "gifts",
        ["gift_id"],
        ["id"],
        ondelete="RESTRICT",
    )
    op.drop_column("recommendations", "source_snippet")
    op.drop_column("recommendations", "source_url")
    op.drop_column("recommendations", "source_title")
    op.drop_column("conversations", "coach")
