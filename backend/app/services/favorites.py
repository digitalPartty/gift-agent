"""Snapshot-based favorites for generated recommendations and catalog gifts."""

from collections.abc import Iterable, Mapping
from typing import Any
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Conversation, Favorite, Gift, Recommendation
from app.schemas.chat import RecommendationVerificationOut
from app.schemas.common import Page
from app.schemas.favorite import FavoriteOut, FavoriteTargetType
from app.services.errors import InvalidInputError, NotFoundError

RECOMMENDATION = "recommendation"
GIFT = "gift"


def _verification(evidence: Mapping[str, object]) -> dict[str, Any] | None:
    raw = evidence.get("verification")
    if not isinstance(raw, dict):
        return None
    try:
        return RecommendationVerificationOut.model_validate(raw).model_dump(mode="json")
    except ValueError:
        return None


def recommendation_snapshot(rec: Recommendation) -> dict[str, Any]:
    """Build a self-contained card snapshot; it survives conversation deletion."""
    evidence = rec.evidence if isinstance(rec.evidence, dict) else {}
    snapshot: dict[str, Any] = {
        "id": str(rec.id),
        "conversation_id": str(rec.conversation_id),
        "gift_id": str(rec.gift_id),
        "name": rec.gift_name,
        "category": rec.category,
        "price": rec.price,
        "match_score": rec.match_score,
        "reason": rec.reason,
        "caution": rec.caution,
        "tags": list(rec.tags or []),
        "source": (
            {
                "title": rec.source_title or "",
                "url": rec.source_url or "",
                "snippet": rec.source_snippet or "",
            }
            if rec.source_url
            else None
        ),
    }
    verification = _verification(evidence)
    if verification is not None:
        snapshot["verification"] = verification
    return snapshot


def gift_snapshot(gift: Gift) -> dict[str, Any]:
    return {
        "id": str(gift.id),
        "name": gift.name,
        "category": gift.category,
        "price": gift.price,
        "currency": gift.currency,
        "description": gift.description,
        "tags": list(gift.tags or []),
        "image_url": gift.image_url,
        "buy_url": gift.buy_url,
    }


async def _build_snapshot(
    session: AsyncSession,
    *,
    user_id: UUID,
    target_type: FavoriteTargetType,
    target_id: UUID,
) -> dict[str, Any]:
    if target_type == RECOMMENDATION:
        rec = await session.scalar(
            select(Recommendation)
            .join(Conversation, Conversation.id == Recommendation.conversation_id)
            .where(Recommendation.id == target_id, Conversation.user_id == user_id)
        )
        if rec is None:
            raise NotFoundError("recommendation not found")
        return recommendation_snapshot(rec)
    if target_type == GIFT:
        gift = await session.scalar(
            select(Gift).where(Gift.id == target_id, Gift.is_active.is_(True))
        )
        if gift is None:
            raise NotFoundError("gift not found")
        return gift_snapshot(gift)
    raise InvalidInputError("不支持的收藏类型")


async def list_favorites(
    session: AsyncSession,
    *,
    user_id: UUID,
    limit: int = 20,
    offset: int = 0,
    target_type: FavoriteTargetType | None = None,
) -> Page[FavoriteOut]:
    filters = [Favorite.user_id == user_id]
    if target_type is not None:
        filters.append(Favorite.target_type == target_type)
    total = int(
        await session.scalar(select(func.count()).select_from(Favorite).where(*filters)) or 0
    )
    rows = await session.scalars(
        select(Favorite)
        .where(*filters)
        .order_by(Favorite.created_at.desc(), Favorite.id.desc())
        .limit(limit)
        .offset(offset)
    )
    return Page[FavoriteOut](
        items=[FavoriteOut.model_validate(item) for item in rows],
        total=total,
        limit=limit,
        offset=offset,
    )


async def create_favorite(
    session: AsyncSession,
    *,
    user_id: UUID,
    target_type: FavoriteTargetType,
    target_id: UUID,
) -> FavoriteOut:
    existing = await session.scalar(
        select(Favorite).where(
            Favorite.user_id == user_id,
            Favorite.target_type == target_type,
            Favorite.target_id == target_id,
        )
    )
    if existing is not None:
        return FavoriteOut.model_validate(existing)

    snapshot = await _build_snapshot(
        session, user_id=user_id, target_type=target_type, target_id=target_id
    )
    favorite = Favorite(
        user_id=user_id,
        target_type=target_type,
        target_id=target_id,
        snapshot=snapshot,
    )
    session.add(favorite)
    try:
        await session.commit()
    except IntegrityError:
        await session.rollback()
        existing = await session.scalar(
            select(Favorite).where(
                Favorite.user_id == user_id,
                Favorite.target_type == target_type,
                Favorite.target_id == target_id,
            )
        )
        if existing is None:
            raise
        return FavoriteOut.model_validate(existing)
    await session.refresh(favorite)
    return FavoriteOut.model_validate(favorite)


async def delete_favorite(session: AsyncSession, *, user_id: UUID, favorite_id: UUID) -> None:
    favorite = await session.scalar(
        select(Favorite).where(Favorite.id == favorite_id, Favorite.user_id == user_id)
    )
    if favorite is None:
        raise NotFoundError("favorite not found")
    await session.delete(favorite)
    await session.commit()


async def favorite_ids_for(
    session: AsyncSession, *, user_id: UUID, recommendation_ids: Iterable[UUID]
) -> dict[UUID, UUID]:
    ids = list(recommendation_ids)
    if not ids:
        return {}
    rows = await session.execute(
        select(Favorite.target_id, Favorite.id).where(
            Favorite.user_id == user_id,
            Favorite.target_type == RECOMMENDATION,
            Favorite.target_id.in_(ids),
        )
    )
    return {target_id: favorite_id for target_id, favorite_id in rows.all()}
