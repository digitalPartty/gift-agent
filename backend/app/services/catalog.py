"""Gift and recipient CRUD for the public catalog and admin console."""

from collections.abc import Sequence
from typing import Any
from uuid import UUID

from sqlalchemy import ColumnElement, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Gift, Recipient, Recommendation, utcnow
from app.schemas.common import Page
from app.schemas.gift import GiftCreate, GiftOut, GiftUpdate
from app.schemas.recipient import RecipientCreate, RecipientOut, RecipientUpdate
from app.services.errors import NotFoundError


async def _paginate[ModelT](
    session: AsyncSession,
    model: type[ModelT],
    *,
    filters: Sequence[ColumnElement[bool]],
    order_by: Sequence[Any],
    limit: int,
    offset: int,
) -> tuple[list[ModelT], int]:
    total = int(await session.scalar(select(func.count()).select_from(model).where(*filters)) or 0)
    stmt = select(model).where(*filters).order_by(*order_by).limit(limit).offset(offset)
    return list((await session.scalars(stmt)).all()), total


async def list_gifts(
    session: AsyncSession,
    *,
    limit: int = 20,
    offset: int = 0,
    query: str | None = None,
    category: str | None = None,
    is_active: bool | None = True,
) -> Page[GiftOut]:
    filters = []
    if query:
        pattern = f"%{query.strip()}%"
        filters.append(
            or_(
                Gift.name.ilike(pattern),
                Gift.category.ilike(pattern),
                Gift.description.ilike(pattern),
            )
        )
    if category:
        filters.append(Gift.category == category)
    if is_active is not None:
        filters.append(Gift.is_active.is_(is_active))

    items, total = await _paginate(
        session,
        Gift,
        filters=filters,
        order_by=[Gift.is_active.desc(), Gift.category, Gift.name],
        limit=limit,
        offset=offset,
    )
    return Page[GiftOut](
        items=[GiftOut.model_validate(item) for item in items],
        total=total,
        limit=limit,
        offset=offset,
    )


async def get_gift(session: AsyncSession, gift_id: UUID) -> Gift:
    gift = await session.get(Gift, gift_id)
    if gift is None:
        raise NotFoundError("gift not found")
    return gift


async def create_gift(session: AsyncSession, payload: GiftCreate) -> Gift:
    gift = Gift(**payload.model_dump())
    session.add(gift)
    await session.commit()
    await session.refresh(gift)
    return gift


async def update_gift(session: AsyncSession, gift_id: UUID, payload: GiftUpdate) -> Gift:
    gift = await get_gift(session, gift_id)
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(gift, key, value)
    gift.updated_at = utcnow()
    await session.commit()
    await session.refresh(gift)
    return gift


async def delete_gift(session: AsyncSession, gift_id: UUID) -> None:
    gift = await get_gift(session, gift_id)
    usage = int(
        await session.scalar(
            select(func.count(Recommendation.id)).where(Recommendation.gift_id == gift_id)
        )
        or 0
    )
    if usage == 0:
        await session.delete(gift)
    else:
        # Keep historical recommendation cards intact once a gift has been used.
        gift.is_active = False
        gift.updated_at = utcnow()
    await session.commit()


async def list_recipients(
    session: AsyncSession,
    *,
    user_id: UUID | None = None,
    limit: int = 20,
    offset: int = 0,
    query: str | None = None,
) -> Page[RecipientOut]:
    filters = []
    if user_id is not None:
        filters.append(Recipient.user_id == user_id)
    if query:
        filters.append(Recipient.name.ilike(f"%{query.strip()}%"))
    items, total = await _paginate(
        session,
        Recipient,
        filters=filters,
        order_by=[Recipient.updated_at.desc()],
        limit=limit,
        offset=offset,
    )
    return Page[RecipientOut](
        items=[RecipientOut.model_validate(item) for item in items],
        total=total,
        limit=limit,
        offset=offset,
    )


async def get_recipient(
    session: AsyncSession, recipient_id: UUID, user_id: UUID | None = None
) -> Recipient:
    filters = [Recipient.id == recipient_id]
    if user_id is not None:
        filters.append(Recipient.user_id == user_id)
    recipient = await session.scalar(select(Recipient).where(*filters))
    if recipient is None:
        raise NotFoundError("recipient not found")
    return recipient


async def create_recipient(
    session: AsyncSession, payload: RecipientCreate, user_id: UUID
) -> Recipient:
    recipient = Recipient(user_id=user_id, **payload.model_dump())
    session.add(recipient)
    await session.commit()
    await session.refresh(recipient)
    return recipient


async def update_recipient(
    session: AsyncSession,
    recipient_id: UUID,
    payload: RecipientUpdate,
    user_id: UUID | None = None,
) -> Recipient:
    recipient = await get_recipient(session, recipient_id, user_id=user_id)
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(recipient, key, value)
    recipient.updated_at = utcnow()
    await session.commit()
    await session.refresh(recipient)
    return recipient


async def delete_recipient(
    session: AsyncSession, recipient_id: UUID, user_id: UUID | None = None
) -> None:
    recipient = await get_recipient(session, recipient_id, user_id=user_id)
    await session.delete(recipient)
    await session.commit()
