from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field, field_validator

from app.schemas.user import (
    DISPLAY_NAME_MAX_LENGTH,
    EMAIL_MAX_LENGTH,
    PASSWORD_MAX_LENGTH,
    PASSWORD_MIN_LENGTH,
    UserOut,
    validate_email,
    validate_password,
)

InviteStatus = Literal["unused", "used", "revoked"]

_MAX_TOKEN_LENGTH = 512
_INVITE_CODE_MAX_LENGTH = 64


def _normalized_email(value: object) -> str:
    if not isinstance(value, str):
        raise ValueError("邮箱格式不正确")
    return validate_email(value)


class RegisterIn(BaseModel):
    email: str = Field(min_length=3, max_length=EMAIL_MAX_LENGTH)
    password: str = Field(min_length=PASSWORD_MIN_LENGTH, max_length=PASSWORD_MAX_LENGTH)
    display_name: str = Field(min_length=1, max_length=DISPLAY_NAME_MAX_LENGTH)
    invite_code: str = Field(min_length=1, max_length=_INVITE_CODE_MAX_LENGTH)

    @field_validator("email", mode="before")
    @classmethod
    def _validate_email(cls, value: object) -> str:
        return _normalized_email(value)

    @field_validator("password")
    @classmethod
    def _validate_password(cls, value: str) -> str:
        return validate_password(value)

    @field_validator("display_name", mode="before")
    @classmethod
    def _validate_display_name(cls, value: object) -> str:
        if not isinstance(value, str):
            raise ValueError("昵称格式不正确")
        display_name = value.strip()
        if not display_name:
            raise ValueError("昵称不能为空")
        return display_name

    @field_validator("invite_code", mode="before")
    @classmethod
    def _validate_invite_code(cls, value: object) -> str:
        if not isinstance(value, str):
            raise ValueError("邀请码格式不正确")
        code = value.strip().upper()
        if not code:
            raise ValueError("请输入邀请码")
        return code


class LoginIn(BaseModel):
    email: str = Field(min_length=3, max_length=EMAIL_MAX_LENGTH)
    password: str = Field(min_length=1, max_length=PASSWORD_MAX_LENGTH)

    @field_validator("email", mode="before")
    @classmethod
    def _validate_email(cls, value: object) -> str:
        return _normalized_email(value)


class EmailIn(BaseModel):
    email: str = Field(min_length=3, max_length=EMAIL_MAX_LENGTH)

    @field_validator("email", mode="before")
    @classmethod
    def _validate_email(cls, value: object) -> str:
        return _normalized_email(value)


class VerifyEmailIn(BaseModel):
    token: str = Field(min_length=1, max_length=_MAX_TOKEN_LENGTH)

    @field_validator("token", mode="before")
    @classmethod
    def _validate_token(cls, value: object) -> str:
        if not isinstance(value, str):
            raise ValueError("令牌格式不正确")
        token = value.strip()
        if not token:
            raise ValueError("令牌不能为空")
        return token


class ResetPasswordIn(BaseModel):
    token: str = Field(min_length=1, max_length=_MAX_TOKEN_LENGTH)
    new_password: str = Field(min_length=PASSWORD_MIN_LENGTH, max_length=PASSWORD_MAX_LENGTH)

    @field_validator("token", mode="before")
    @classmethod
    def _validate_token(cls, value: object) -> str:
        if not isinstance(value, str):
            raise ValueError("令牌格式不正确")
        token = value.strip()
        if not token:
            raise ValueError("令牌不能为空")
        return token

    @field_validator("new_password")
    @classmethod
    def _validate_new_password(cls, value: str) -> str:
        return validate_password(value)


class ChangePasswordIn(BaseModel):
    current_password: str = Field(min_length=1, max_length=PASSWORD_MAX_LENGTH)
    new_password: str = Field(min_length=PASSWORD_MIN_LENGTH, max_length=PASSWORD_MAX_LENGTH)

    @field_validator("new_password")
    @classmethod
    def _validate_new_password(cls, value: str) -> str:
        return validate_password(value)


class OkOut(BaseModel):
    ok: bool = True


class RegisterOut(BaseModel):
    user: UserOut
    dev_verification_url: str | None = None


class ResendVerificationOut(BaseModel):
    ok: bool = True
    dev_verification_url: str | None = None


class ForgotPasswordOut(BaseModel):
    ok: bool = True
    dev_reset_url: str | None = None


class InviteOut(BaseModel):
    id: UUID
    code_prefix: str
    created_at: datetime
    used_at: datetime | None = None
    used_by_user_id: UUID | None = None
    used_by_email: str | None = None
    revoked_at: datetime | None = None
    status: InviteStatus


class InviteListOut(BaseModel):
    items: list[InviteOut]
    total: int


class InviteCreatedOut(BaseModel):
    invite: InviteOut
    code: str
