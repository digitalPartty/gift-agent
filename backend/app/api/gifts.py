from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Gift
from app.db.session import get_session
from app.schemas.common import Page
from app.schemas.gift import GiftOut
from app.services import catalog as catalog_service

router = APIRouter(prefix="/api/gifts", tags=["gifts"])


@router.get("", response_model=Page[GiftOut])
async def list_gifts(
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
    q: str | None = None,
    category: str | None = None,
    session: AsyncSession = Depends(get_session),
) -> Page[GiftOut]:
    return await catalog_service.list_gifts(
        session,
        limit=limit,
        offset=offset,
        query=q,
        category=category,
        is_active=True,
    )


@router.get("/{gift_id}", response_model=GiftOut)
async def get_gift(gift_id: UUID, session: AsyncSession = Depends(get_session)) -> Gift:
    return await catalog_service.get_gift(session, gift_id)
