from datetime import datetime
from typing import Annotated, Literal, Self
from urllib.parse import urlparse
from uuid import UUID

from pydantic import AfterValidator, BaseModel, StringConstraints, model_validator

SearchProviderName = Literal["firecrawl", "tavily", "exa", "serper", "bocha", "searxng"]

SEARCH_PROVIDER_NAMES: tuple[str, ...] = (
    "firecrawl",
    "tavily",
    "exa",
    "serper",
    "bocha",
    "searxng",
)


def _normalize_base_url(value: str) -> str:
    value = value.strip()
    parsed = urlparse(value)
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        raise ValueError("Base URL 必须是 http(s) 地址")
    return value.rstrip("/")


DisplayName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
ModelName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
TrimmedModel = Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)]
BaseUrl = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=500),
    AfterValidator(_normalize_base_url),
]
RequiredApiKey = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)
]
ApiKey = Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)]


class UserLlmConfigCreate(BaseModel):
    display_name: DisplayName
    base_url: BaseUrl
    api_key: RequiredApiKey
    model: ModelName
    extract_model: TrimmedModel | None = None


class UserLlmConfigUpdate(BaseModel):
    display_name: DisplayName | None = None
    base_url: BaseUrl | None = None
    api_key: RequiredApiKey | None = None
    model: ModelName | None = None
    extract_model: TrimmedModel | None = None


class UserLlmConfigOut(BaseModel):
    id: UUID
    display_name: str
    base_url: str
    model: str
    extract_model: str | None
    api_key_set: bool
    api_key_masked: str
    created_at: datetime
    updated_at: datetime


class _SearchFields(BaseModel):
    provider: SearchProviderName
    display_name: DisplayName
    api_key: ApiKey = ""
    base_url: BaseUrl | None = None

    @model_validator(mode="after")
    def validate_provider_fields(self) -> Self:
        if self.provider == "searxng":
            if not self.base_url:
                raise ValueError("SearXNG 必须填写 Base URL")
        elif self.provider != "firecrawl" and not self.api_key:
            raise ValueError("该搜索服务必须填写 API Key")
        return self


class UserSearchConfigCreate(_SearchFields):
    pass


class _SearchFieldsUpdate(BaseModel):
    display_name: DisplayName | None = None
    api_key: ApiKey | None = None
    base_url: BaseUrl | None = None


class UserSearchConfigUpdate(_SearchFieldsUpdate):
    provider: SearchProviderName | None = None


class UserSearchConfigOut(BaseModel):
    id: UUID
    provider: str
    display_name: str
    base_url: str | None
    api_key_set: bool
    api_key_masked: str
    created_at: datetime
    updated_at: datetime


class PlatformLlmOut(BaseModel):
    id: UUID
    provider_id: str
    display_name: str
    base_url: str
    default_model: str
    extract_model: str | None


class PlatformSearchOut(BaseModel):
    id: UUID
    provider: str
    display_name: str
    base_url: str | None


class ActiveSelectionOut(BaseModel):
    source: Literal["own", "platform"]
    id: UUID


class ReadinessItem(BaseModel):
    ready: bool
    source: Literal["own", "platform"] | None = None
    label: str | None = None
    reason: str | None = None


class ReadinessOut(BaseModel):
    llm: ReadinessItem
    search: ReadinessItem
    chat_ready: bool
    recommendation_ready: bool


class ResourcesOut(BaseModel):
    llm_configs: list[UserLlmConfigOut]
    search_configs: list[UserSearchConfigOut]
    platform_llms: list[PlatformLlmOut]
    platform_searches: list[PlatformSearchOut]
    platform_llm_enabled: bool
    platform_search_enabled: bool
    active_llm: ActiveSelectionOut | None
    active_search: ActiveSelectionOut | None
    readiness: ReadinessOut


class SearchProviderCreate(_SearchFields):
    is_active: bool | None = None


class SearchProviderUpdate(_SearchFieldsUpdate):
    is_active: bool | None = None


class SearchProviderOut(BaseModel):
    id: UUID
    provider: str
    display_name: str
    base_url: str | None
    is_active: bool
    api_key_set: bool
    api_key_masked: str
    created_at: datetime
    updated_at: datetime


class SearchProviderList(BaseModel):
    items: list[SearchProviderOut]
    total: int
