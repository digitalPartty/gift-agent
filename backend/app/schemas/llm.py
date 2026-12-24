import re
from datetime import datetime
from typing import Literal
from urllib.parse import urlparse
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

LlmProtocol = Literal["openai-completions"]


class LlmModelOption(BaseModel):
    id: str = Field(min_length=1, max_length=200)
    display_name: str | None = Field(default=None, max_length=200)


class LlmProviderCreate(BaseModel):
    provider_id: str = Field(min_length=2, max_length=64)
    display_name: str = Field(min_length=1, max_length=120)
    base_url: str = Field(min_length=1, max_length=500)
    api_protocol: LlmProtocol = "openai-completions"
    api_key: str = Field(min_length=1, max_length=2000)
    models: list[LlmModelOption] = Field(min_length=1, max_length=200)
    default_model: str = Field(min_length=1, max_length=200)
    extract_model: str | None = Field(default=None, max_length=200)

    @field_validator("provider_id")
    @classmethod
    def validate_provider_id(cls, value: str) -> str:
        if not re.fullmatch(r"[a-z0-9][a-z0-9_-]*", value):
            raise ValueError("Provider ID 只能用小写字母、数字、- 和 _")
        return value

    @field_validator("base_url")
    @classmethod
    def validate_base_url(cls, value: str) -> str:
        parsed = urlparse(value)
        if parsed.scheme not in {"http", "https"} or not parsed.netloc:
            raise ValueError("基础 URL 必须是 http(s) 地址")
        return value.rstrip("/")

    @model_validator(mode="after")
    def validate_models(self) -> "LlmProviderCreate":
        ids = [model.id for model in self.models]
        if len(ids) != len(set(ids)):
            raise ValueError("模型 ID 不能重复")
        if self.default_model not in ids:
            raise ValueError("默认模型必须在模型列表中")
        if self.extract_model and self.extract_model not in ids:
            raise ValueError("抽取模型必须在模型列表中")
        return self


class LlmProviderUpdate(BaseModel):
    display_name: str | None = Field(default=None, min_length=1, max_length=120)
    base_url: str | None = Field(default=None, min_length=1, max_length=500)
    api_protocol: LlmProtocol | None = None
    api_key: str | None = Field(default=None, min_length=1, max_length=2000)
    models: list[LlmModelOption] | None = Field(default=None, min_length=1, max_length=200)
    default_model: str | None = Field(default=None, min_length=1, max_length=200)
    extract_model: str | None = Field(default=None, max_length=200)
    is_active: bool | None = None

    @field_validator("base_url")
    @classmethod
    def validate_base_url(cls, value: str | None) -> str | None:
        if value is not None:
            parsed = urlparse(value)
            if parsed.scheme not in {"http", "https"} or not parsed.netloc:
                raise ValueError("基础 URL 必须是 http(s) 地址")
            return value.rstrip("/")
        return value


class LlmProviderOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    provider_id: str
    display_name: str
    base_url: str
    api_protocol: str
    models: list[LlmModelOption]
    default_model: str
    extract_model: str | None
    is_active: bool
    api_key_set: bool
    api_key_masked: str
    created_at: datetime
    updated_at: datetime


class LlmProviderList(BaseModel):
    items: list[LlmProviderOut]
    total: int


class LlmStatusOut(BaseModel):
    enabled: bool
    source: Literal["database", "environment", "none"]
    provider_id: str | None = None
    display_name: str | None = None
    model: str | None = None
    extract_model: str | None = None


class LlmProbeIn(BaseModel):
    base_url: str = Field(min_length=1, max_length=500)
    api_key: str = Field(default="", max_length=2000)
    provider_id: UUID | None = None

    @field_validator("base_url")
    @classmethod
    def validate_base_url(cls, value: str) -> str:
        parsed = urlparse(value)
        if parsed.scheme not in {"http", "https"} or not parsed.netloc:
            raise ValueError("基础 URL 必须是 http(s) 地址")
        return value.rstrip("/")


class LlmProbeOut(BaseModel):
    items: list[LlmModelOption]
