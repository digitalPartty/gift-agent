"""Create or update the initial owner account and claim unowned data.

Run from the backend directory::

    uv run python scripts/seed_owner.py --email owner@example.com --password '...'
"""

import argparse
import asyncio
import secrets
import sys
from datetime import UTC, datetime
from pathlib import Path

_BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(_BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(_BACKEND_DIR))

from sqlalchemy import func, select, update  # noqa: E402

from app.core.config import get_settings  # noqa: E402
from app.core.event_loop import configure_event_loop  # noqa: E402
from app.core.security import hash_password  # noqa: E402
from app.db.models import Conversation, Recipient, User  # noqa: E402
from app.db.session import SessionLocal  # noqa: E402

PLACEHOLDER_OWNER_EMAIL = "owner@gift-agent.local"
DEFAULT_DISPLAY_NAME = "管理员"
PASSWORD_MIN_LENGTH = 8
PASSWORD_MAX_LENGTH = 128


def _generate_password() -> str:
    return secrets.token_urlsafe(12)


async def seed_owner(
    *,
    email: str,
    password: str | None = None,
    display_name: str | None = None,
) -> dict[str, object]:
    normalized_email = email.strip().lower()
    if not normalized_email or "@" not in normalized_email:
        raise ValueError("邮箱格式不正确")

    generated_password: str | None = None
    if password:
        if not (PASSWORD_MIN_LENGTH <= len(password) <= PASSWORD_MAX_LENGTH):
            raise ValueError(f"密码长度需在 {PASSWORD_MIN_LENGTH}-{PASSWORD_MAX_LENGTH} 之间")
    else:
        generated_password = _generate_password()
        password = generated_password

    async with SessionLocal() as session:
        user = await session.scalar(select(User).where(User.email == normalized_email))
        created = False
        if user is None and normalized_email != PLACEHOLDER_OWNER_EMAIL:
            # The migration seeds a placeholder owner that owns all legacy data. Reuse it
            # (changing its email) instead of creating a second account that owns nothing.
            placeholder = await session.scalar(
                select(User).where(User.email == PLACEHOLDER_OWNER_EMAIL)
            )
            if placeholder is not None:
                user = placeholder

        if user is None:
            user = User(
                email=normalized_email,
                password_hash=hash_password(password),
                display_name=display_name or DEFAULT_DISPLAY_NAME,
                email_verified_at=datetime.now(UTC),
                is_disabled=False,
            )
            session.add(user)
            created = True
        else:
            user.email = normalized_email
            if display_name:
                user.display_name = display_name
            elif not user.display_name:
                user.display_name = DEFAULT_DISPLAY_NAME
            user.password_hash = hash_password(password)
            if user.email_verified_at is None:
                user.email_verified_at = datetime.now(UTC)
            user.is_disabled = False

        await session.flush()

        conversations_to_claim = int(
            await session.scalar(
                select(func.count(Conversation.id)).where(Conversation.user_id.is_(None))
            )
            or 0
        )
        recipients_to_claim = int(
            await session.scalar(
                select(func.count(Recipient.id)).where(Recipient.user_id.is_(None))
            )
            or 0
        )
        await session.execute(
            update(Conversation).where(Conversation.user_id.is_(None)).values(user_id=user.id)
        )
        await session.execute(
            update(Recipient).where(Recipient.user_id.is_(None)).values(user_id=user.id)
        )
        await session.commit()

        return {
            "user_id": str(user.id),
            "email": user.email,
            "display_name": user.display_name,
            "created": created,
            "conversations_reassigned": conversations_to_claim,
            "recipients_reassigned": recipients_to_claim,
            "generated_password": generated_password,
        }


def main() -> None:
    configure_event_loop()
    settings = get_settings()

    parser = argparse.ArgumentParser(description="Create or update the Gift Agent owner account")
    parser.add_argument(
        "--email",
        default=None,
        help="owner email (default: settings.owner_email / OWNER_EMAIL)",
    )
    parser.add_argument(
        "--password",
        default=None,
        help="owner password (default: OWNER_PASSWORD, otherwise a random one is generated)",
    )
    parser.add_argument(
        "--display-name",
        default=None,
        help=f"display name for a new/unnamed owner (default: {DEFAULT_DISPLAY_NAME})",
    )
    args = parser.parse_args()

    email = args.email or settings.owner_email
    password = args.password or settings.owner_password or None
    try:
        result = asyncio.run(
            seed_owner(email=email, password=password, display_name=args.display_name)
        )
    except ValueError as exc:
        parser.error(str(exc))

    print(f"owner ready: email={result['email']} user_id={result['user_id']}")
    print(f"created={result['created']} display_name={result['display_name']}")
    print(
        "reassigned: "
        f"conversations={result['conversations_reassigned']} "
        f"recipients={result['recipients_reassigned']}"
    )
    generated_password = result["generated_password"]
    if isinstance(generated_password, str):
        print(f"generated password (shown once, save it now): {generated_password}")


if __name__ == "__main__":
    main()
