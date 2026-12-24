"""Add user accounts, per-user resources, favorites and data ownership.

Revision ID: 0004_user_features
Revises: 0003_web_search_coach
Create Date: 2026-12-23
"""

from collections.abc import Sequence
from datetime import UTC, datetime
from uuid import uuid4

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

from app.core.security import decrypt_secret, encrypt_secret

revision: str = "0004_user_features"
down_revision: str | None = "0003_web_search_coach"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

OWNER_EMAIL = "owner@gift-agent.local"


def _timestamps() -> list[sa.Column]:
    return [
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
    ]


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("email", sa.String(length=320), nullable=False),
        sa.Column("password_hash", sa.Text(), nullable=False),
        sa.Column("display_name", sa.String(length=100), nullable=False),
        sa.Column("email_verified_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("is_disabled", sa.Boolean(), nullable=False),
        sa.Column("platform_llm_enabled", sa.Boolean(), nullable=False),
        sa.Column("platform_search_enabled", sa.Boolean(), nullable=False),
        sa.Column("active_llm_source", sa.String(length=16), nullable=True),
        sa.Column("active_llm_id", sa.Uuid(), nullable=True),
        sa.Column("active_search_source", sa.String(length=16), nullable=True),
        sa.Column("active_search_id", sa.Uuid(), nullable=True),
        *_timestamps(),
        sa.PrimaryKeyConstraint("id", name="pk_users"),
        sa.UniqueConstraint("email", name="uq_users_email"),
    )
    op.create_index("ix_users_email", "users", ["email"])

    op.create_table(
        "user_llm_configs",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("display_name", sa.String(length=120), nullable=False),
        sa.Column("base_url", sa.String(length=500), nullable=False),
        sa.Column("api_key", sa.Text(), nullable=False),
        sa.Column("model", sa.String(length=200), nullable=False),
        sa.Column("extract_model", sa.String(length=200), nullable=True),
        *_timestamps(),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name="fk_user_llm_configs_user_id_users",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_user_llm_configs"),
    )
    op.create_index("ix_user_llm_configs_user_id", "user_llm_configs", ["user_id"])

    op.create_table(
        "user_search_configs",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("provider", sa.String(length=24), nullable=False),
        sa.Column("display_name", sa.String(length=120), nullable=False),
        sa.Column("api_key", sa.Text(), nullable=False),
        sa.Column("base_url", sa.String(length=500), nullable=True),
        *_timestamps(),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name="fk_user_search_configs_user_id_users",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_user_search_configs"),
    )
    op.create_index("ix_user_search_configs_user_id", "user_search_configs", ["user_id"])

    op.create_table(
        "search_providers",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("provider", sa.String(length=24), nullable=False),
        sa.Column("display_name", sa.String(length=120), nullable=False),
        sa.Column("api_key", sa.Text(), nullable=False),
        sa.Column("base_url", sa.String(length=500), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False),
        *_timestamps(),
        sa.PrimaryKeyConstraint("id", name="pk_search_providers"),
        sa.UniqueConstraint("provider", name="uq_search_providers_provider"),
    )

    op.create_table(
        "user_sessions",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("token_hash", sa.String(length=64), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["user_id"], ["users.id"], name="fk_user_sessions_user_id_users", ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id", name="pk_user_sessions"),
        sa.UniqueConstraint("token_hash", name="uq_user_sessions_token_hash"),
    )
    op.create_index("ix_user_sessions_user_id", "user_sessions", ["user_id"])
    op.create_index("ix_user_sessions_token_hash", "user_sessions", ["token_hash"])

    op.create_table(
        "invite_codes",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("code_hash", sa.String(length=64), nullable=False),
        sa.Column("code_prefix", sa.String(length=16), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("used_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("used_by_user_id", sa.Uuid(), nullable=True),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(
            ["used_by_user_id"],
            ["users.id"],
            name="fk_invite_codes_used_by_user_id_users",
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_invite_codes"),
        sa.UniqueConstraint("code_hash", name="uq_invite_codes_code_hash"),
    )
    op.create_index("ix_invite_codes_code_hash", "invite_codes", ["code_hash"])

    op.create_table(
        "email_tokens",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("purpose", sa.String(length=24), nullable=False),
        sa.Column("token_hash", sa.String(length=64), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("used_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["user_id"], ["users.id"], name="fk_email_tokens_user_id_users", ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id", name="pk_email_tokens"),
        sa.UniqueConstraint("token_hash", name="uq_email_tokens_token_hash"),
    )
    op.create_index("ix_email_tokens_user_id", "email_tokens", ["user_id"])
    op.create_index("ix_email_tokens_token_hash", "email_tokens", ["token_hash"])

    op.create_table(
        "favorites",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("target_type", sa.String(length=24), nullable=False),
        sa.Column("target_id", sa.Uuid(), nullable=False),
        sa.Column("snapshot", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["user_id"], ["users.id"], name="fk_favorites_user_id_users", ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id", name="pk_favorites"),
        sa.UniqueConstraint("user_id", "target_type", "target_id", name="uq_favorites_user_target"),
    )
    op.create_index("ix_favorites_user_id", "favorites", ["user_id"])

    owner_id = uuid4()
    users_table = sa.table(
        "users",
        sa.column("id", sa.Uuid()),
        sa.column("email", sa.String()),
        sa.column("password_hash", sa.Text()),
        sa.column("display_name", sa.String()),
        sa.column("email_verified_at", sa.DateTime(timezone=True)),
        sa.column("is_disabled", sa.Boolean()),
        sa.column("platform_llm_enabled", sa.Boolean()),
        sa.column("platform_search_enabled", sa.Boolean()),
    )
    op.get_bind().execute(
        users_table.insert().values(
            id=owner_id,
            email=OWNER_EMAIL,
            password_hash="!unusable",
            display_name="管理员",
            email_verified_at=datetime.now(UTC),
            is_disabled=False,
            platform_llm_enabled=False,
            platform_search_enabled=False,
        )
    )

    op.add_column("conversations", sa.Column("user_id", sa.Uuid(), nullable=True))
    op.add_column("recipients", sa.Column("user_id", sa.Uuid(), nullable=True))
    op.execute(
        sa.text("UPDATE conversations SET user_id = :owner_id WHERE user_id IS NULL").bindparams(
            owner_id=owner_id
        )
    )
    op.execute(
        sa.text("UPDATE recipients SET user_id = :owner_id WHERE user_id IS NULL").bindparams(
            owner_id=owner_id
        )
    )
    op.alter_column("conversations", "user_id", nullable=False)
    op.alter_column("recipients", "user_id", nullable=False)
    op.create_foreign_key(
        "fk_conversations_user_id_users",
        "conversations",
        "users",
        ["user_id"],
        ["id"],
        ondelete="CASCADE",
    )
    op.create_foreign_key(
        "fk_recipients_user_id_users",
        "recipients",
        "users",
        ["user_id"],
        ["id"],
        ondelete="CASCADE",
    )
    op.create_index("ix_conversations_user_id", "conversations", ["user_id"])
    op.create_index("ix_recipients_user_id", "recipients", ["user_id"])

    # Encrypt platform model keys that were previously stored as plaintext.
    bind = op.get_bind()
    rows = bind.execute(sa.text("SELECT id, api_key FROM llm_providers")).all()
    for row in rows:
        if row.api_key and not str(row.api_key).startswith("enc:v1:"):
            bind.execute(
                sa.text("UPDATE llm_providers SET api_key = :key WHERE id = :id").bindparams(
                    key=encrypt_secret(str(row.api_key)), id=row.id
                )
            )


def downgrade() -> None:
    bind = op.get_bind()
    rows = bind.execute(sa.text("SELECT id, api_key FROM llm_providers")).all()
    for row in rows:
        if row.api_key:
            bind.execute(
                sa.text("UPDATE llm_providers SET api_key = :key WHERE id = :id").bindparams(
                    key=decrypt_secret(str(row.api_key)), id=row.id
                )
            )

    op.drop_index("ix_recipients_user_id", table_name="recipients")
    op.drop_index("ix_conversations_user_id", table_name="conversations")
    op.drop_constraint("fk_recipients_user_id_users", "recipients", type_="foreignkey")
    op.drop_constraint("fk_conversations_user_id_users", "conversations", type_="foreignkey")
    op.drop_column("recipients", "user_id")
    op.drop_column("conversations", "user_id")
    op.drop_table("favorites")
    op.drop_table("email_tokens")
    op.drop_table("invite_codes")
    op.drop_table("user_sessions")
    op.drop_table("search_providers")
    op.drop_table("user_search_configs")
    op.drop_table("user_llm_configs")
    op.drop_index("ix_users_email", table_name="users")
    op.drop_table("users")
