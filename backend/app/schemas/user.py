import re
from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.common import ORMModel

EMAIL_MAX_LENGTH = 320
PASSWORD_MIN_LENGTH = 8
PASSWORD_MAX_LENGTH = 128
DISPLAY_NAME_MAX_LENGTH = 100

_EMAIL_PATTERN = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def normalize_email(value: str) -> str:
    return value.strip().lower()


def validate_email(value: str) -> str:
    email = normalize_email(value)
    if len(email) > EMAIL_MAX_LENGTH or not _EMAIL_PATTERN.fullmatch(email):
        raise ValueError("邮箱格式不正确")
    return email


def validate_password(value: str) -> str:
    if len(value) < PASSWORD_MIN_LENGTH:
        raise ValueError(f"密码至少需要 {PASSWORD_MIN_LENGTH} 位")
    if len(value) > PASSWORD_MAX_LENGTH:
        raise ValueError(f"密码不能超过 {PASSWORD_MAX_LENGTH} 位")
    if not value.strip():
        raise ValueError("密码不能全为空白字符")
    return value


class UserOut(ORMModel):
    id: UUID
    email: str
    display_name: str
    email_verified_at: datetime | None = None
    is_disabled: bool
    platform_llm_enabled: bool
    platform_search_enabled: bool
    created_at: datetime


class UserUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    display_name: str = Field(min_length=1, max_length=DISPLAY_NAME_MAX_LENGTH)

    @field_validator("display_name", mode="before")
    @classmethod
    def validate_display_name(cls, value: object) -> str:
        if not isinstance(value, str):
            raise ValueError("昵称格式不正确")
        display_name = value.strip()
        if not display_name:
            raise ValueError("昵称不能为空")
        return display_name


class AdminUserOut(UserOut):
    conversation_count: int
    recipient_count: int
    llm_config_count: int
    search_config_count: int


class AdminUserListOut(BaseModel):
    items: list[AdminUserOut]
    total: int


class AdminUserUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    is_disabled: bool | None = None
    platform_llm_enabled: bool | None = None
    platform_search_enabled: bool | None = None
