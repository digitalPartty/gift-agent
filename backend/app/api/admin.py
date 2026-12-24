from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_admin
from app.core.config import Settings, get_settings
from app.db.models import Gift, Recipient, User
from app.db.session import get_session
from app.schemas.admin import AdminRecommendationOut, AdminStats
from app.schemas.chat import ConversationDetail, ConversationSummary
from app.schemas.common import Page
from app.schemas.gift import GiftCreate, GiftOut, GiftUpdate
from app.schemas.recipient import RecipientCreate, RecipientOut, RecipientUpdate
from app.services import admin as admin_service
from app.services import catalog as catalog_service
from app.services import conversation as conversation_service
from app.services.errors import InvalidInputError

router = APIRouter(
    prefix="/api/admin",
    tags=["admin"],
    dependencies=[Depends(require_admin)],
)


@router.get("/stats", response_model=AdminStats)
async def get_stats(session: AsyncSession = Depends(get_session)) -> AdminStats:
    return await admin_service.get_admin_stats(session)


@router.get("/recommendations", response_model=Page[AdminRecommendationOut])
async def list_recommendations(
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
    q: str | None = None,
    session: AsyncSession = Depends(get_session),
) -> Page[AdminRecommendationOut]:
    return await admin_service.list_recommendations(session, limit=limit, offset=offset, query=q)


@router.get("/gifts", response_model=Page[GiftOut])
async def list_gifts(
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
    q: str | None = None,
    category: str | None = None,
    is_active: bool | None = None,
    session: AsyncSession = Depends(get_session),
) -> Page[GiftOut]:
    return await catalog_service.list_gifts(
        session,
        limit=limit,
        offset=offset,
        query=q,
        category=category,
        is_active=is_active,
    )


@router.post("/gifts", response_model=GiftOut, status_code=status.HTTP_201_CREATED)
async def create_gift(payload: GiftCreate, session: AsyncSession = Depends(get_session)) -> Gift:
    return await catalog_service.create_gift(session, payload)


@router.get("/gifts/{gift_id}", response_model=GiftOut)
async def get_gift(gift_id: UUID, session: AsyncSession = Depends(get_session)) -> Gift:
    return await catalog_service.get_gift(session, gift_id)


@router.patch("/gifts/{gift_id}", response_model=GiftOut)
async def update_gift(
    gift_id: UUID,
    payload: GiftUpdate,
    session: AsyncSession = Depends(get_session),
) -> Gift:
    return await catalog_service.update_gift(session, gift_id, payload)


@router.delete("/gifts/{gift_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_gift(gift_id: UUID, session: AsyncSession = Depends(get_session)) -> Response:
    await catalog_service.delete_gift(session, gift_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/conversations", response_model=Page[ConversationSummary])
async def list_conversations(
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
    q: str | None = None,
    stage: str | None = None,
    session: AsyncSession = Depends(get_session),
) -> Page[ConversationSummary]:
    return await conversation_service.list_conversations(
        session, user_id=None, limit=limit, offset=offset, query=q, stage=stage
    )


@router.get("/conversations/{conversation_id}", response_model=ConversationDetail)
async def get_conversation(
    conversation_id: UUID, session: AsyncSession = Depends(get_session)
) -> ConversationDetail:
    return await conversation_service.get_conversation(session, conversation_id, user_id=None)


@router.delete("/conversations/{conversation_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_conversation(
    conversation_id: UUID, session: AsyncSession = Depends(get_session)
) -> Response:
    await conversation_service.delete_conversation(session, conversation_id, user_id=None)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/recipients", response_model=Page[RecipientOut])
async def list_recipients(
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
    q: str | None = None,
    session: AsyncSession = Depends(get_session),
) -> Page[RecipientOut]:
    return await catalog_service.list_recipients(session, limit=limit, offset=offset, query=q)


@router.post("/recipients", response_model=RecipientOut, status_code=status.HTTP_201_CREATED)
async def create_recipient(
    payload: RecipientCreate,
    session: AsyncSession = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> Recipient:
    owner_id = await session.scalar(select(User.id).where(User.email == settings.owner_email))
    if owner_id is None:
        raise InvalidInputError("未找到初始 owner 用户，请先执行数据库迁移")
    return await catalog_service.create_recipient(session, payload, user_id=owner_id)


@router.patch("/recipients/{recipient_id}", response_model=RecipientOut)
async def update_recipient(
    recipient_id: UUID,
    payload: RecipientUpdate,
    session: AsyncSession = Depends(get_session),
) -> Recipient:
    return await catalog_service.update_recipient(session, recipient_id, payload)
