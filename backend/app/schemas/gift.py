from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field, field_validator

from app.schemas.common import ORMModel


class GiftBase(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    category: str = Field(min_length=1, max_length=80)
    price: int = Field(ge=0, le=10_000_000)
    currency: str = Field(default="CNY", min_length=3, max_length=8)
    description: str = Field(default="", max_length=4000)
    tags: list[str] = Field(default_factory=list)
    suitable_relations: list[str] = Field(default_factory=list)
    occasions: list[str] = Field(default_factory=list)
    style: list[str] = Field(default_factory=list)
    keywords: list[str] = Field(default_factory=list)
    reason_hint: str = Field(default="", max_length=2000)
    risk_notes: str = Field(default="", max_length=2000)
    buy_url: str | None = Field(default=None, max_length=500)
    image_url: str | None = Field(default=None, max_length=500)
    is_active: bool = True

    @field_validator("tags", "suitable_relations", "occasions", "style", "keywords")
    @classmethod
    def clean_list(cls, value: list[str]) -> list[str]:
        return list(dict.fromkeys(item.strip() for item in value if item.strip()))


class GiftCreate(GiftBase):
    pass


class GiftUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    category: str | None = Field(default=None, min_length=1, max_length=80)
    price: int | None = Field(default=None, ge=0, le=10_000_000)
    currency: str | None = Field(default=None, min_length=3, max_length=8)
    description: str | None = Field(default=None, max_length=4000)
    tags: list[str] | None = None
    suitable_relations: list[str] | None = None
    occasions: list[str] | None = None
    style: list[str] | None = None
    keywords: list[str] | None = None
    reason_hint: str | None = Field(default=None, max_length=2000)
    risk_notes: str | None = Field(default=None, max_length=2000)
    buy_url: str | None = Field(default=None, max_length=500)
    image_url: str | None = Field(default=None, max_length=500)
    is_active: bool | None = None

    @field_validator("tags", "suitable_relations", "occasions", "style", "keywords")
    @classmethod
    def clean_optional_list(cls, value: list[str] | None) -> list[str] | None:
        if value is None:
            return None
        return list(dict.fromkeys(item.strip() for item in value if item.strip()))


class GiftOut(ORMModel):
    id: UUID
    name: str
    category: str
    price: int
    currency: str
    description: str
    tags: list[str]
    suitable_relations: list[str]
    occasions: list[str]
    style: list[str]
    keywords: list[str]
    reason_hint: str
    risk_notes: str
    buy_url: str | None
    image_url: str | None
    is_active: bool
    created_at: datetime
    updated_at: datetime
