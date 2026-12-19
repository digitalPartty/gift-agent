from datetime import date, datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, Field

from app.schemas.common import ORMModel


class RecipientCreate(BaseModel):
    name: str | None = Field(default=None, max_length=100)
    relation: str | None = Field(default=None, max_length=40)
    birthday: date | None = None
    profile: dict[str, Any] = Field(default_factory=dict)


class RecipientUpdate(BaseModel):
    name: str | None = Field(default=None, max_length=100)
    relation: str | None = Field(default=None, max_length=40)
    birthday: date | None = None
    profile: dict[str, Any] | None = None


class RecipientOut(ORMModel):
    id: UUID
    name: str | None
    relation: str | None
    birthday: date | None
    profile: dict[str, Any]
    created_at: datetime
    updated_at: datetime
