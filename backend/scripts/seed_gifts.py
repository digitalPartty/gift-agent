import argparse
import asyncio
import json
import sys
from pathlib import Path
from typing import Any
from uuid import NAMESPACE_URL, UUID, uuid5

_BACKEND_DIR = Path(__file__).resolve().parents[1]
_REPO_DIR = _BACKEND_DIR.parent
sys.path.insert(0, str(_BACKEND_DIR))

from sqlalchemy import select  # noqa: E402

from app.core.event_loop import configure_event_loop  # noqa: E402
from app.db.models import Gift  # noqa: E402
from app.db.session import SessionLocal  # noqa: E402

SEED_PATH = _REPO_DIR / "data" / "gifts.seed.json"


def _gift_id(slug: str) -> UUID:
    return uuid5(NAMESPACE_URL, f"gift-agent:gift:{slug}")


def load_seed() -> list[dict[str, Any]]:
    raw = json.loads(SEED_PATH.read_text(encoding="utf-8"))
    if not isinstance(raw, list):
        raise ValueError("gifts.seed.json must contain a list")
    return [item for item in raw if isinstance(item, dict)]


async def seed(force: bool = False) -> tuple[int, int]:
    items = load_seed()
    inserted = 0
    updated = 0
    async with SessionLocal() as session:
        existing_ids = set((await session.scalars(select(Gift.id))).all())
        for raw in items:
            slug = str(raw["slug"])
            gift_id = _gift_id(slug)
            values = {
                key: value
                for key, value in raw.items()
                if key != "slug" and key in Gift.__table__.columns
            }
            if gift_id in existing_ids:
                if force:
                    gift = await session.get(Gift, gift_id)
                    if gift is not None:
                        for key, value in values.items():
                            setattr(gift, key, value)
                        updated += 1
                continue
            session.add(Gift(id=gift_id, **values))
            inserted += 1
        await session.commit()
    return inserted, updated


def main() -> None:
    configure_event_loop()
    parser = argparse.ArgumentParser(description="Seed the gift catalog")
    parser.add_argument("--force", action="store_true", help="overwrite existing seed gifts")
    args = parser.parse_args()
    inserted, updated = asyncio.run(seed(force=args.force))
    print(f"seed complete: inserted={inserted} updated={updated}")


if __name__ == "__main__":
    main()
