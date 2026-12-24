from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_admin
from app.db.session import get_session
from app.schemas.auth import InviteCreatedOut, InviteListOut
from app.schemas.user import AdminUserListOut, AdminUserOut, AdminUserUpdate
from app.services import auth as auth_service

router = APIRouter(
    prefix="/api/admin",
    tags=["admin"],
    dependencies=[Depends(require_admin)],
)


@router.get("/users", response_model=AdminUserListOut)
async def list_users(
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
    q: str | None = None,
    session: AsyncSession = Depends(get_session),
) -> AdminUserListOut:
    return await auth_service.list_users(session, limit=limit, offset=offset, query=q)


@router.patch("/users/{user_id}", response_model=AdminUserOut)
async def update_user(
    user_id: UUID,
    payload: AdminUserUpdate,
    session: AsyncSession = Depends(get_session),
) -> AdminUserOut:
    return await auth_service.update_user(session, user_id, payload)


@router.get("/invites", response_model=InviteListOut)
async def list_invites(
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
    session: AsyncSession = Depends(get_session),
) -> InviteListOut:
    return await auth_service.list_invites(session, limit=limit, offset=offset)


@router.post("/invites", response_model=InviteCreatedOut, status_code=status.HTTP_201_CREATED)
async def create_invite(session: AsyncSession = Depends(get_session)) -> InviteCreatedOut:
    return await auth_service.create_invite(session)


@router.delete("/invites/{invite_id}", status_code=status.HTTP_204_NO_CONTENT)
async def revoke_invite(invite_id: UUID, session: AsyncSession = Depends(get_session)) -> Response:
    await auth_service.revoke_invite(session, invite_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
