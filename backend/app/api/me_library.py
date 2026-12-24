from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.db.models import Recipient, User
from app.db.session import get_session
from app.schemas.common import Page
from app.schemas.favorite import FavoriteCreate, FavoriteOut, FavoriteTargetType
from app.schemas.recipient import RecipientCreate, RecipientOut, RecipientUpdate
from app.services import catalog as catalog_service
from app.services import favorites as favorites_service

router = APIRouter(prefix="/api/me", tags=["me"])


@router.get("/recipients", response_model=Page[RecipientOut])
async def list_recipients(
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
    q: str | None = None,
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
) -> Page[RecipientOut]:
    return await catalog_service.list_recipients(
        session, user_id=user.id, limit=limit, offset=offset, query=q
    )


@router.get("/recipients/{recipient_id}", response_model=RecipientOut)
async def get_recipient(
    recipient_id: UUID,
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
) -> Recipient:
    return await catalog_service.get_recipient(session, recipient_id, user_id=user.id)


@router.post("/recipients", response_model=RecipientOut, status_code=status.HTTP_201_CREATED)
async def create_recipient(
    payload: RecipientCreate,
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
) -> Recipient:
    return await catalog_service.create_recipient(session, payload, user_id=user.id)


@router.patch("/recipients/{recipient_id}", response_model=RecipientOut)
async def update_recipient(
    recipient_id: UUID,
    payload: RecipientUpdate,
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
) -> Recipient:
    return await catalog_service.update_recipient(session, recipient_id, payload, user_id=user.id)


@router.delete("/recipients/{recipient_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_recipient(
    recipient_id: UUID,
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
) -> Response:
    await catalog_service.delete_recipient(session, recipient_id, user_id=user.id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/favorites", response_model=Page[FavoriteOut])
async def list_favorites(
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
    target_type: FavoriteTargetType | None = None,
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
) -> Page[FavoriteOut]:
    return await favorites_service.list_favorites(
        session,
        user_id=user.id,
        limit=limit,
        offset=offset,
        target_type=target_type,
    )


@router.post("/favorites", response_model=FavoriteOut, status_code=status.HTTP_201_CREATED)
async def create_favorite(
    payload: FavoriteCreate,
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
) -> FavoriteOut:
    return await favorites_service.create_favorite(
        session,
        user_id=user.id,
        target_type=payload.target_type,
        target_id=payload.target_id,
    )


@router.delete("/favorites/{favorite_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_favorite(
    favorite_id: UUID,
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
) -> Response:
    await favorites_service.delete_favorite(session, user_id=user.id, favorite_id=favorite_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
