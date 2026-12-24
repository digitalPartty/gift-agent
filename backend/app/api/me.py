from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.db.models import User
from app.db.session import get_session
from app.schemas.user import UserOut, UserUpdate
from app.services import auth as auth_service

router = APIRouter(prefix="/api/me", tags=["me"])


@router.patch("", response_model=UserOut)
async def update_me(
    payload: UserUpdate,
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
) -> User:
    return await auth_service.update_profile(session, user, payload.display_name)
