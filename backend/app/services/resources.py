from dataclasses import dataclass
from typing import Literal, cast
from urllib.parse import urlparse
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.security import decrypt_secret, encrypt_secret
from app.db.models import (
    LlmProvider,
    SearchProvider,
    User,
    UserLlmConfig,
    UserSearchConfig,
    utcnow,
)
from app.integrations.web_search import SearchRuntime
from app.schemas.resources import (
    SEARCH_PROVIDER_NAMES,
    ActiveSelectionOut,
    PlatformLlmOut,
    PlatformSearchOut,
    ReadinessItem,
    ReadinessOut,
    ResourcesOut,
    SearchProviderCreate,
    SearchProviderOut,
    SearchProviderUpdate,
    UserLlmConfigCreate,
    UserLlmConfigOut,
    UserLlmConfigUpdate,
    UserSearchConfigCreate,
    UserSearchConfigOut,
    UserSearchConfigUpdate,
)
from app.services.errors import ConflictError, ForbiddenError, InvalidInputError, NotFoundError
from app.services.llm_providers import LLMRuntime, mask_api_key


def _search_config_error(provider: str, api_key: str, base_url: str | None) -> str | None:
    if provider not in SEARCH_PROVIDER_NAMES:
        return "不支持的搜索服务"
    if provider == "searxng":
        if not base_url:
            return "SearXNG 必须填写 Base URL"
        parsed = urlparse(base_url)
        if parsed.scheme not in {"http", "https"} or not parsed.netloc:
            return "SearXNG Base URL 必须是 http(s) 地址"
        return None
    if provider == "firecrawl":
        # Firecrawl supports a keyless public endpoint (the original search mode).
        return None
    if not api_key.strip():
        return "该搜索服务必须填写 API Key"
    return None


def user_llm_config_to_out(config: UserLlmConfig) -> UserLlmConfigOut:
    api_key = decrypt_secret(config.api_key)
    return UserLlmConfigOut(
        id=config.id,
        display_name=config.display_name,
        base_url=config.base_url,
        model=config.model,
        extract_model=config.extract_model,
        api_key_set=bool(api_key),
        api_key_masked=mask_api_key(api_key),
        created_at=config.created_at,
        updated_at=config.updated_at,
    )


def user_search_config_to_out(config: UserSearchConfig) -> UserSearchConfigOut:
    api_key = decrypt_secret(config.api_key)
    return UserSearchConfigOut(
        id=config.id,
        provider=config.provider,
        display_name=config.display_name,
        base_url=config.base_url,
        api_key_set=bool(api_key),
        api_key_masked=mask_api_key(api_key),
        created_at=config.created_at,
        updated_at=config.updated_at,
    )


def platform_llm_to_out(provider: LlmProvider) -> PlatformLlmOut:
    return PlatformLlmOut(
        id=provider.id,
        provider_id=provider.provider_id,
        display_name=provider.display_name,
        base_url=provider.base_url,
        default_model=provider.default_model,
        extract_model=provider.extract_model,
    )


def platform_search_to_out(provider: SearchProvider) -> PlatformSearchOut:
    return PlatformSearchOut(
        id=provider.id,
        provider=provider.provider,
        display_name=provider.display_name,
        base_url=provider.base_url,
    )


def search_provider_to_out(provider: SearchProvider) -> SearchProviderOut:
    api_key = decrypt_secret(provider.api_key)
    return SearchProviderOut(
        id=provider.id,
        provider=provider.provider,
        display_name=provider.display_name,
        base_url=provider.base_url,
        is_active=provider.is_active,
        api_key_set=bool(api_key),
        api_key_masked=mask_api_key(api_key),
        created_at=provider.created_at,
        updated_at=provider.updated_at,
    )


async def list_user_llm_configs(session: AsyncSession, user: User) -> list[UserLlmConfig]:
    rows = await session.scalars(
        select(UserLlmConfig)
        .where(UserLlmConfig.user_id == user.id)
        .order_by(UserLlmConfig.created_at.asc(), UserLlmConfig.id.asc())
    )
    return list(rows)


async def list_user_search_configs(session: AsyncSession, user: User) -> list[UserSearchConfig]:
    rows = await session.scalars(
        select(UserSearchConfig)
        .where(UserSearchConfig.user_id == user.id)
        .order_by(UserSearchConfig.created_at.asc(), UserSearchConfig.id.asc())
    )
    return list(rows)


async def get_user_llm_config(session: AsyncSession, user: User, config_id: UUID) -> UserLlmConfig:
    config = await session.scalar(
        select(UserLlmConfig).where(
            UserLlmConfig.id == config_id,
            UserLlmConfig.user_id == user.id,
        )
    )
    if config is None:
        raise NotFoundError("模型配置不存在")
    return config


async def get_user_search_config(
    session: AsyncSession, user: User, config_id: UUID
) -> UserSearchConfig:
    config = await session.scalar(
        select(UserSearchConfig).where(
            UserSearchConfig.id == config_id,
            UserSearchConfig.user_id == user.id,
        )
    )
    if config is None:
        raise NotFoundError("搜索配置不存在")
    return config


async def create_user_llm_config(
    session: AsyncSession, user: User, payload: UserLlmConfigCreate
) -> UserLlmConfig:
    config = UserLlmConfig(
        user_id=user.id,
        display_name=payload.display_name.strip(),
        base_url=payload.base_url,
        api_key=encrypt_secret(payload.api_key.strip()),
        model=payload.model.strip(),
        extract_model=payload.extract_model,
    )
    session.add(config)
    await session.flush()
    if user.active_llm_source is None and user.active_llm_id is None:
        user.active_llm_source = "own"
        user.active_llm_id = config.id
    await session.commit()
    await session.refresh(config)
    return config


async def update_user_llm_config(
    session: AsyncSession,
    user: User,
    config_id: UUID,
    payload: UserLlmConfigUpdate,
) -> UserLlmConfig:
    config = await get_user_llm_config(session, user, config_id)
    values = payload.model_dump(exclude_unset=True)
    api_key = values.get("api_key")
    if api_key is not None and not api_key.strip():
        raise InvalidInputError("API Key 不能为空")
    if "display_name" in values and values["display_name"] is not None:
        config.display_name = values["display_name"].strip()
    if "base_url" in values and values["base_url"] is not None:
        config.base_url = values["base_url"]
    if "model" in values and values["model"] is not None:
        config.model = values["model"].strip()
    if "extract_model" in values:
        config.extract_model = values["extract_model"] or None
    if api_key is not None:
        config.api_key = encrypt_secret(api_key.strip())
    config.updated_at = utcnow()
    await session.commit()
    await session.refresh(config)
    return config


async def delete_user_llm_config(session: AsyncSession, user: User, config_id: UUID) -> None:
    config = await get_user_llm_config(session, user, config_id)
    if user.active_llm_source == "own" and user.active_llm_id == config.id:
        user.active_llm_source = None
        user.active_llm_id = None
    await session.delete(config)
    await session.commit()


async def activate_user_llm_config(
    session: AsyncSession, user: User, config_id: UUID
) -> UserLlmConfig:
    config = await get_user_llm_config(session, user, config_id)
    user.active_llm_source = "own"
    user.active_llm_id = config.id
    await session.commit()
    await session.refresh(config)
    return config


async def create_user_search_config(
    session: AsyncSession, user: User, payload: UserSearchConfigCreate
) -> UserSearchConfig:
    api_key = payload.api_key.strip()
    error = _search_config_error(payload.provider, api_key, payload.base_url)
    if error is not None:
        raise InvalidInputError(error)
    config = UserSearchConfig(
        user_id=user.id,
        provider=payload.provider,
        display_name=payload.display_name.strip(),
        api_key=encrypt_secret(api_key) if api_key else "",
        base_url=payload.base_url,
    )
    session.add(config)
    await session.flush()
    if user.active_search_source is None and user.active_search_id is None:
        user.active_search_source = "own"
        user.active_search_id = config.id
    await session.commit()
    await session.refresh(config)
    return config


async def update_user_search_config(
    session: AsyncSession,
    user: User,
    config_id: UUID,
    payload: UserSearchConfigUpdate,
) -> UserSearchConfig:
    config = await get_user_search_config(session, user, config_id)
    values = payload.model_dump(exclude_unset=True)
    provider = values.get("provider") or config.provider
    provider_changed = provider != config.provider
    api_key_changed = "api_key" in values and values["api_key"] is not None
    if api_key_changed:
        api_key = values["api_key"].strip()
    elif provider_changed:
        api_key = ""
    else:
        api_key = decrypt_secret(config.api_key)
    if "base_url" in values:
        base_url = values["base_url"]
    elif provider_changed and provider != "searxng":
        base_url = None
    else:
        base_url = config.base_url
    error = _search_config_error(provider, api_key, base_url)
    if error is not None:
        raise InvalidInputError(error)
    config.provider = provider
    if "display_name" in values and values["display_name"] is not None:
        config.display_name = values["display_name"].strip()
    if api_key_changed or provider_changed:
        config.api_key = encrypt_secret(api_key) if api_key else ""
    if "base_url" in values or provider_changed:
        config.base_url = base_url
    config.updated_at = utcnow()
    await session.commit()
    await session.refresh(config)
    return config


async def delete_user_search_config(session: AsyncSession, user: User, config_id: UUID) -> None:
    config = await get_user_search_config(session, user, config_id)
    if user.active_search_source == "own" and user.active_search_id == config.id:
        user.active_search_source = None
        user.active_search_id = None
    await session.delete(config)
    await session.commit()


async def activate_user_search_config(
    session: AsyncSession, user: User, config_id: UUID
) -> UserSearchConfig:
    config = await get_user_search_config(session, user, config_id)
    user.active_search_source = "own"
    user.active_search_id = config.id
    await session.commit()
    await session.refresh(config)
    return config


async def _get_llm_provider(session: AsyncSession, provider_id: UUID) -> LlmProvider:
    provider = await session.get(LlmProvider, provider_id)
    if provider is None:
        raise NotFoundError("平台模型不存在")
    return provider


async def _get_search_provider(session: AsyncSession, provider_id: UUID) -> SearchProvider:
    provider = await session.get(SearchProvider, provider_id)
    if provider is None:
        raise NotFoundError("平台搜索不存在")
    return provider


async def select_platform_llm(session: AsyncSession, user: User, provider_id: UUID) -> LlmProvider:
    if not user.platform_llm_enabled:
        raise ForbiddenError("未获得平台模型使用授权")
    provider = await _get_llm_provider(session, provider_id)
    if not provider.is_active:
        raise ForbiddenError("平台模型已停用")
    user.active_llm_source = "platform"
    user.active_llm_id = provider.id
    await session.commit()
    await session.refresh(provider)
    return provider


async def select_platform_search(
    session: AsyncSession, user: User, provider_id: UUID
) -> SearchProvider:
    if not user.platform_search_enabled:
        raise ForbiddenError("未获得平台搜索使用授权")
    provider = await _get_search_provider(session, provider_id)
    if not provider.is_active:
        raise ForbiddenError("平台搜索已停用")
    user.active_search_source = "platform"
    user.active_search_id = provider.id
    await session.commit()
    await session.refresh(provider)
    return provider


@dataclass(frozen=True)
class _LlmResolution:
    runtime: LLMRuntime | None
    selection: ActiveSelectionOut | None
    readiness: ReadinessItem


@dataclass(frozen=True)
class _SearchResolution:
    runtime: SearchRuntime | None
    selection: ActiveSelectionOut | None
    readiness: ReadinessItem


ReadinessSource = Literal["own", "platform"]


def _ready(source: ReadinessSource, label: str) -> ReadinessItem:
    return ReadinessItem(ready=True, source=source, label=label)


def _not_ready(
    reason: str,
    source: ReadinessSource | None = None,
    label: str | None = None,
) -> ReadinessItem:
    return ReadinessItem(ready=False, source=source, label=label, reason=reason)


def _invalid_selection(source: str | None, label: str) -> tuple[None, ReadinessItem]:
    if source in {"own", "platform"}:
        return None, _not_ready(f"当前{label}选择无效", cast(ReadinessSource, source))
    return None, _not_ready(f"当前{label}选择无效")


async def _resolve_llm(session: AsyncSession, settings: Settings, user: User) -> _LlmResolution:
    source = user.active_llm_source
    active_id = user.active_llm_id
    if active_id is None:
        if source is None:
            return _LlmResolution(None, None, _not_ready("尚未选择模型配置"))
        selection, item = _invalid_selection(source, "模型")
        return _LlmResolution(None, selection, item)
    if source == "own":
        config = await session.scalar(
            select(UserLlmConfig).where(
                UserLlmConfig.id == active_id,
                UserLlmConfig.user_id == user.id,
            )
        )
        if config is None:
            return _LlmResolution(
                None,
                None,
                _not_ready("当前选择的模型配置不存在", "own"),
            )
        selection = ActiveSelectionOut(source="own", id=config.id)
        api_key = decrypt_secret(config.api_key)
        if not api_key.strip():
            return _LlmResolution(
                None,
                selection,
                _not_ready("当前模型配置的 API 密钥不可用", "own", config.display_name),
            )
        return _LlmResolution(
            LLMRuntime(
                source="own",
                provider_id=str(config.id),
                display_name=config.display_name,
                base_url=config.base_url,
                api_key=api_key,
                model=config.model,
                extract_model=config.extract_model or None,
                timeout_seconds=settings.llm_timeout_seconds,
                temperature=settings.llm_temperature,
            ),
            selection,
            _ready("own", config.display_name),
        )
    if source == "platform":
        if not user.platform_llm_enabled:
            return _LlmResolution(
                None,
                None,
                _not_ready("未获得平台模型使用授权", "platform"),
            )
        provider = await session.get(LlmProvider, active_id)
        if provider is None:
            return _LlmResolution(
                None,
                None,
                _not_ready("当前选择的平台模型不存在", "platform"),
            )
        if not provider.is_active:
            return _LlmResolution(
                None,
                None,
                _not_ready("当前选择的平台模型已停用", "platform", provider.display_name),
            )
        selection = ActiveSelectionOut(source="platform", id=provider.id)
        api_key = decrypt_secret(provider.api_key)
        if not api_key.strip():
            return _LlmResolution(
                None,
                selection,
                _not_ready("平台模型的 API 密钥不可用", "platform", provider.display_name),
            )
        return _LlmResolution(
            LLMRuntime(
                source="platform",
                provider_id=provider.provider_id,
                display_name=provider.display_name,
                base_url=provider.base_url,
                api_key=api_key,
                model=provider.default_model,
                extract_model=provider.extract_model or None,
                timeout_seconds=settings.llm_timeout_seconds,
                temperature=settings.llm_temperature,
            ),
            selection,
            _ready("platform", provider.display_name),
        )
    selection, item = _invalid_selection(source, "模型")
    return _LlmResolution(None, selection, item)


async def _resolve_search(
    session: AsyncSession, settings: Settings, user: User
) -> _SearchResolution:
    source = user.active_search_source
    active_id = user.active_search_id
    if active_id is None:
        if source is None:
            return _SearchResolution(None, None, _not_ready("尚未选择搜索配置"))
        selection, item = _invalid_selection(source, "搜索")
        return _SearchResolution(None, selection, item)
    if source == "own":
        config = await session.scalar(
            select(UserSearchConfig).where(
                UserSearchConfig.id == active_id,
                UserSearchConfig.user_id == user.id,
            )
        )
        if config is None:
            return _SearchResolution(
                None,
                None,
                _not_ready("当前选择的搜索配置不存在", "own"),
            )
        selection = ActiveSelectionOut(source="own", id=config.id)
        api_key = decrypt_secret(config.api_key)
        error = _search_config_error(config.provider, api_key, config.base_url)
        if error is not None:
            return _SearchResolution(
                None,
                selection,
                _not_ready(f"当前搜索配置不可用：{error}", "own", config.display_name),
            )
        return _SearchResolution(
            SearchRuntime(
                provider=config.provider,
                api_key=api_key,
                base_url=config.base_url if config.provider == "searxng" else None,
                timeout_seconds=settings.web_search_timeout_seconds,
            ),
            selection,
            _ready("own", config.display_name),
        )
    if source == "platform":
        if not user.platform_search_enabled:
            return _SearchResolution(
                None,
                None,
                _not_ready("未获得平台搜索使用授权", "platform"),
            )
        provider = await session.get(SearchProvider, active_id)
        if provider is None:
            return _SearchResolution(
                None,
                None,
                _not_ready("当前选择的平台搜索不存在", "platform"),
            )
        if not provider.is_active:
            return _SearchResolution(
                None,
                None,
                _not_ready("当前选择的平台搜索已停用", "platform", provider.display_name),
            )
        selection = ActiveSelectionOut(source="platform", id=provider.id)
        api_key = decrypt_secret(provider.api_key)
        error = _search_config_error(provider.provider, api_key, provider.base_url)
        if error is not None:
            return _SearchResolution(
                None,
                selection,
                _not_ready(f"当前平台搜索不可用：{error}", "platform", provider.display_name),
            )
        return _SearchResolution(
            SearchRuntime(
                provider=provider.provider,
                api_key=api_key,
                base_url=provider.base_url if provider.provider == "searxng" else None,
                timeout_seconds=settings.web_search_timeout_seconds,
            ),
            selection,
            _ready("platform", provider.display_name),
        )
    selection, item = _invalid_selection(source, "搜索")
    return _SearchResolution(None, selection, item)


async def resolve_user_llm_runtime(
    session: AsyncSession, settings: Settings, user: User
) -> LLMRuntime | None:
    return (await _resolve_llm(session, settings, user)).runtime


async def resolve_user_search_runtime(
    session: AsyncSession, settings: Settings, user: User
) -> SearchRuntime | None:
    return (await _resolve_search(session, settings, user)).runtime


def _readiness_out(llm_item: ReadinessItem, search_item: ReadinessItem) -> ReadinessOut:
    return ReadinessOut(
        llm=llm_item,
        search=search_item,
        chat_ready=llm_item.ready,
        recommendation_ready=llm_item.ready and search_item.ready,
    )


async def get_resources(session: AsyncSession, user: User) -> ResourcesOut:
    llm_configs = await list_user_llm_configs(session, user)
    search_configs = await list_user_search_configs(session, user)
    platform_llms: list[PlatformLlmOut] = []
    if user.platform_llm_enabled:
        llm_rows = await session.scalars(
            select(LlmProvider)
            .where(LlmProvider.is_active.is_(True))
            .order_by(LlmProvider.display_name.asc(), LlmProvider.id.asc())
        )
        platform_llms = [platform_llm_to_out(row) for row in llm_rows]
    platform_searches: list[PlatformSearchOut] = []
    if user.platform_search_enabled:
        search_rows = await session.scalars(
            select(SearchProvider)
            .where(SearchProvider.is_active.is_(True))
            .order_by(SearchProvider.display_name.asc(), SearchProvider.id.asc())
        )
        platform_searches = [platform_search_to_out(row) for row in search_rows]
    settings = get_settings()
    llm_resolution = await _resolve_llm(session, settings, user)
    search_resolution = await _resolve_search(session, settings, user)
    return ResourcesOut(
        llm_configs=[user_llm_config_to_out(config) for config in llm_configs],
        search_configs=[user_search_config_to_out(config) for config in search_configs],
        platform_llms=platform_llms,
        platform_searches=platform_searches,
        platform_llm_enabled=bool(user.platform_llm_enabled),
        platform_search_enabled=bool(user.platform_search_enabled),
        active_llm=llm_resolution.selection,
        active_search=search_resolution.selection,
        readiness=_readiness_out(llm_resolution.readiness, search_resolution.readiness),
    )


async def get_readiness(session: AsyncSession, user: User) -> ReadinessOut:
    settings = get_settings()
    llm_resolution = await _resolve_llm(session, settings, user)
    search_resolution = await _resolve_search(session, settings, user)
    return _readiness_out(llm_resolution.readiness, search_resolution.readiness)


async def list_search_providers(session: AsyncSession) -> list[SearchProvider]:
    rows = await session.scalars(
        select(SearchProvider).order_by(SearchProvider.created_at.asc(), SearchProvider.id.asc())
    )
    return list(rows)


async def get_search_provider(session: AsyncSession, provider_key: UUID) -> SearchProvider:
    provider = await session.get(SearchProvider, provider_key)
    if provider is None:
        raise NotFoundError("搜索 Provider 不存在")
    return provider


async def create_search_provider(
    session: AsyncSession, payload: SearchProviderCreate
) -> SearchProvider:
    api_key = payload.api_key.strip()
    error = _search_config_error(payload.provider, api_key, payload.base_url)
    if error is not None:
        raise InvalidInputError(error)
    duplicate = await session.scalar(
        select(SearchProvider.id).where(SearchProvider.provider == payload.provider)
    )
    if duplicate is not None:
        raise ConflictError("搜索 Provider 已存在")
    if payload.is_active is not None:
        is_active = payload.is_active
    else:
        existing = await session.scalar(select(SearchProvider.id).limit(1))
        is_active = existing is None
    provider = SearchProvider(
        provider=payload.provider,
        display_name=payload.display_name.strip(),
        api_key=encrypt_secret(api_key) if api_key else "",
        base_url=payload.base_url,
        is_active=is_active,
    )
    session.add(provider)
    try:
        await session.commit()
    except IntegrityError as exc:
        await session.rollback()
        raise ConflictError("搜索 Provider 已存在") from exc
    await session.refresh(provider)
    return provider


async def update_search_provider(
    session: AsyncSession,
    provider_key: UUID,
    payload: SearchProviderUpdate,
) -> SearchProvider:
    provider = await get_search_provider(session, provider_key)
    values = payload.model_dump(exclude_unset=True)
    api_key_changed = "api_key" in values and values["api_key"] is not None
    api_key = values["api_key"].strip() if api_key_changed else decrypt_secret(provider.api_key)
    base_url = values.get("base_url", provider.base_url)
    error = _search_config_error(provider.provider, api_key, base_url)
    if error is not None:
        raise InvalidInputError(error)
    if "display_name" in values and values["display_name"] is not None:
        provider.display_name = values["display_name"].strip()
    if api_key_changed:
        provider.api_key = encrypt_secret(api_key) if api_key else ""
    if "base_url" in values:
        provider.base_url = base_url
    if "is_active" in values and values["is_active"] is not None:
        provider.is_active = values["is_active"]
    provider.updated_at = utcnow()
    await session.commit()
    await session.refresh(provider)
    return provider


async def delete_search_provider(session: AsyncSession, provider_key: UUID) -> None:
    provider = await get_search_provider(session, provider_key)
    await session.delete(provider)
    await session.commit()
