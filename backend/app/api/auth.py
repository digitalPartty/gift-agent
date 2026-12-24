from typing import Literal

from fastapi import APIRouter, Depends, Request, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.config import Settings, get_settings
from app.db.models import User
from app.db.session import get_session
from app.schemas.auth import (
    ChangePasswordIn,
    EmailIn,
    ForgotPasswordOut,
    LoginIn,
    OkOut,
    RegisterIn,
    RegisterOut,
    ResendVerificationOut,
    ResetPasswordIn,
    VerifyEmailIn,
)
from app.schemas.user import UserOut
from app.services import auth as auth_service

router = APIRouter(prefix="/api/auth", tags=["auth"])

SameSite = Literal["lax", "strict", "none"]


def _samesite(settings: Settings) -> SameSite:
    value = settings.cookie_samesite.lower()
    if value == "strict":
        return "strict"
    if value == "none":
        return "none"
    return "lax"


def _set_session_cookie(response: Response, token: str, settings: Settings) -> None:
    response.set_cookie(
        key=settings.session_cookie_name,
        value=token,
        max_age=settings.session_expire_days * 24 * 60 * 60,
        path="/",
        secure=settings.cookie_secure,
        httponly=True,
        samesite=_samesite(settings),
    )


def _clear_session_cookie(response: Response, settings: Settings) -> None:
    response.delete_cookie(
        key=settings.session_cookie_name,
        path="/",
        secure=settings.cookie_secure,
        httponly=True,
        samesite=_samesite(settings),
    )


def _session_token(request: Request, settings: Settings) -> str | None:
    cookie_token = request.cookies.get(settings.session_cookie_name)
    if cookie_token:
        return cookie_token
    authorization = request.headers.get("authorization")
    if authorization:
        scheme, _, token = authorization.partition(" ")
        if scheme.lower() == "bearer" and token.strip():
            return token.strip()
    return None


@router.post("/register", response_model=RegisterOut, status_code=status.HTTP_201_CREATED)
async def register(
    payload: RegisterIn,
    session: AsyncSession = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> RegisterOut:
    return await auth_service.register(session, settings, payload)


@router.post("/login", response_model=UserOut)
async def login(
    payload: LoginIn,
    response: Response,
    session: AsyncSession = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> User:
    user, token = await auth_service.login(session, settings, payload)
    _set_session_cookie(response, token, settings)
    return user


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout(
    request: Request,
    session: AsyncSession = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> Response:
    token = _session_token(request, settings)
    await auth_service.logout(session, token)
    response = Response(status_code=status.HTTP_204_NO_CONTENT)
    _clear_session_cookie(response, settings)
    return response


@router.get("/me", response_model=UserOut)
async def get_me(user: User = Depends(get_current_user)) -> User:
    return user


@router.post("/verify-email", response_model=OkOut)
async def verify_email(
    payload: VerifyEmailIn,
    session: AsyncSession = Depends(get_session),
) -> OkOut:
    await auth_service.verify_email(session, payload.token)
    return OkOut()


@router.post("/resend-verification", response_model=ResendVerificationOut)
async def resend_verification(
    payload: EmailIn,
    session: AsyncSession = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> ResendVerificationOut:
    return await auth_service.resend_verification(session, settings, payload)


@router.post("/forgot-password", response_model=ForgotPasswordOut)
async def forgot_password(
    payload: EmailIn,
    session: AsyncSession = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> ForgotPasswordOut:
    return await auth_service.forgot_password(session, settings, payload)


@router.post("/reset-password", response_model=OkOut)
async def reset_password(
    payload: ResetPasswordIn,
    session: AsyncSession = Depends(get_session),
) -> OkOut:
    return await auth_service.reset_password(session, payload)


@router.post("/change-password", response_model=OkOut)
async def change_password(
    payload: ChangePasswordIn,
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
) -> OkOut:
    return await auth_service.change_password(session, user, payload)
