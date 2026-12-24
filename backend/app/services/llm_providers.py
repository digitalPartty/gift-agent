from dataclasses import dataclass
from typing import Any
from uuid import UUID

import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.security import decrypt_secret, encrypt_secret
from app.db.models import LlmProvider, utcnow
from app.integrations.http import create_http_client
from app.integrations.llm import LLMClient, OpenAICompatLLMClient
from app.schemas.llm import (
    LlmModelOption,
    LlmProviderCreate,
    LlmProviderOut,
    LlmProviderUpdate,
    LlmStatusOut,
)
from app.services.errors import ConflictError, InvalidInputError, NotFoundError


class LLMProbeError(Exception):
    pass


def mask_api_key(value: str) -> str:
    if not value:
        return ""
    prefix = value.split("-", 1)[0].split("_", 1)[0] if any(c in value for c in "-_") else ""
    if len(value) >= len(prefix) + 5 + 4 + 8:
        return f"{value[:5]}••••••••{value[-4:]}"
    return "•" * 12


def provider_to_out(provider: LlmProvider) -> LlmProviderOut:
    api_key = decrypt_secret(provider.api_key)
    return LlmProviderOut(
        id=provider.id,
        provider_id=provider.provider_id,
        display_name=provider.display_name,
        base_url=provider.base_url,
        api_protocol=provider.api_protocol,
        models=[LlmModelOption(**item) for item in provider.models],
        default_model=provider.default_model,
        extract_model=provider.extract_model,
        is_active=provider.is_active,
        api_key_set=bool(api_key),
        api_key_masked=mask_api_key(api_key),
        created_at=provider.created_at,
        updated_at=provider.updated_at,
    )


def provider_api_key(provider: LlmProvider) -> str:
    """Return the decrypted provider key for internal calls such as probing."""
    return decrypt_secret(provider.api_key)


def _model_ids(models: list[dict[str, Any]]) -> list[str]:
    return [str(item["id"]) for item in models if isinstance(item.get("id"), str)]


async def list_providers(session: AsyncSession) -> list[LlmProvider]:
    rows = await session.scalars(
        select(LlmProvider).order_by(LlmProvider.is_active.desc(), LlmProvider.updated_at.desc())
    )
    return list(rows)


async def get_provider(session: AsyncSession, provider_key: UUID) -> LlmProvider:
    provider = await session.get(LlmProvider, provider_key)
    if provider is None:
        raise NotFoundError("model provider not found")
    return provider


async def create_provider(session: AsyncSession, payload: LlmProviderCreate) -> LlmProvider:
    duplicate = await session.scalar(
        select(LlmProvider.id).where(LlmProvider.provider_id == payload.provider_id)
    )
    if duplicate is not None:
        raise ConflictError("Provider ID 已存在")
    active = await session.scalar(
        select(LlmProvider.id).where(LlmProvider.is_active.is_(True)).limit(1)
    )
    provider = LlmProvider(
        provider_id=payload.provider_id,
        display_name=payload.display_name,
        base_url=payload.base_url,
        api_protocol=payload.api_protocol,
        api_key=encrypt_secret(payload.api_key),
        models=[model.model_dump() for model in payload.models],
        default_model=payload.default_model,
        extract_model=payload.extract_model or None,
        is_active=active is None,
    )
    session.add(provider)
    await session.commit()
    await session.refresh(provider)
    return provider


async def update_provider(
    session: AsyncSession, provider_key: UUID, payload: LlmProviderUpdate
) -> LlmProvider:
    provider = await get_provider(session, provider_key)
    values = payload.model_dump(exclude_unset=True)
    api_key = values.pop("api_key", None)
    if api_key is not None:
        provider.api_key = encrypt_secret(api_key)
    for field in ("display_name", "base_url", "api_protocol"):
        if field in values and values[field] is not None:
            setattr(provider, field, values[field])
    if "models" in values and values["models"] is not None:
        provider.models = [
            LlmModelOption(**item).model_dump() if isinstance(item, dict) else item.model_dump()
            for item in values["models"]
        ]
    if "default_model" in values and values["default_model"] is not None:
        provider.default_model = values["default_model"]
    if "extract_model" in values:
        provider.extract_model = values["extract_model"] or None
    if "is_active" in values and values["is_active"] is not None:
        provider.is_active = values["is_active"]

    ids = _model_ids(provider.models)
    if len(ids) != len(set(ids)):
        raise InvalidInputError("模型 ID 不能重复")
    if provider.default_model not in ids:
        raise InvalidInputError("默认模型必须在模型列表中")
    if provider.extract_model and provider.extract_model not in ids:
        raise InvalidInputError("抽取模型必须在模型列表中")

    provider.updated_at = utcnow()
    await session.commit()
    await session.refresh(provider)
    return provider


async def activate_provider(session: AsyncSession, provider_key: UUID) -> LlmProvider:
    provider = await get_provider(session, provider_key)
    provider.is_active = True
    provider.updated_at = utcnow()
    await session.commit()
    await session.refresh(provider)
    return provider


async def delete_provider(session: AsyncSession, provider_key: UUID) -> None:
    provider = await get_provider(session, provider_key)
    await session.delete(provider)
    await session.commit()


def _parse_model_items(payload: Any) -> list[LlmModelOption]:
    if isinstance(payload, dict):
        raw = payload.get("data")
        if not isinstance(raw, list):
            raw = payload.get("models")
    else:
        raw = payload
    if not isinstance(raw, list):
        raise LLMProbeError("端点返回的模型列表格式不认识，请手动添加模型")
    items: list[LlmModelOption] = []
    for entry in raw:
        model_id_raw: Any = None
        display_name_raw: Any = None
        if isinstance(entry, str):
            model_id_raw = entry
        elif isinstance(entry, dict):
            model_id_raw = entry.get("id") or entry.get("name")
            display_name_raw = entry.get("display_name") or entry.get("name")
        else:
            continue
        if isinstance(model_id_raw, str) and model_id_raw.strip():
            items.append(
                LlmModelOption(
                    id=model_id_raw.strip(),
                    display_name=display_name_raw if isinstance(display_name_raw, str) else None,
                )
            )
    if not items:
        raise LLMProbeError("端点没有返回可用模型，请手动添加模型")
    return list({item.id: item for item in items}.values())


async def probe_models(
    base_url: str,
    api_key: str,
    *,
    transport: httpx.AsyncBaseTransport | None = None,
) -> list[LlmModelOption]:
    """Ask an OpenAI-compatible endpoint for its model list (GET {base_url}/models)."""
    try:
        async with create_http_client(timeout=15.0, transport=transport) as client:
            response = await client.get(
                f"{base_url.rstrip('/')}/models",
                headers={
                    "Authorization": f"Bearer {api_key}",
                    "Accept": "application/json",
                },
            )
    except (httpx.HTTPError, httpx.InvalidURL) as exc:
        raise LLMProbeError(f"获取可用模型失败：{type(exc).__name__}") from exc
    if response.status_code >= 400:
        raise LLMProbeError(f"获取可用模型失败：HTTP {response.status_code}")
    try:
        payload = response.json()
    except ValueError as exc:
        raise LLMProbeError("端点返回的不是 JSON") from exc
    return _parse_model_items(payload)


@dataclass(frozen=True)
class LLMRuntime:
    source: str
    provider_id: str | None
    display_name: str | None
    base_url: str
    api_key: str
    model: str
    extract_model: str | None
    timeout_seconds: float
    temperature: float


def _runtime_from_settings(settings: Settings) -> LLMRuntime | None:
    if not settings.llm_api_key.strip():
        return None
    return LLMRuntime(
        source="environment",
        provider_id=None,
        display_name=None,
        base_url=settings.llm_base_url,
        api_key=settings.llm_api_key,
        model=settings.llm_model,
        extract_model=settings.llm_extract_model or None,
        timeout_seconds=settings.llm_timeout_seconds,
        temperature=settings.llm_temperature,
    )


async def resolve_llm_runtime(session: AsyncSession, settings: Settings) -> LLMRuntime | None:
    """Active database provider wins; the old .env values remain as a bootstrap fallback."""
    provider = await session.scalar(
        select(LlmProvider)
        .where(LlmProvider.is_active.is_(True))
        .order_by(LlmProvider.updated_at.desc())
        .limit(1)
    )
    api_key = decrypt_secret(provider.api_key) if provider is not None else ""
    if provider is not None and api_key:
        return LLMRuntime(
            source="database",
            provider_id=provider.provider_id,
            display_name=provider.display_name,
            base_url=provider.base_url,
            api_key=api_key,
            model=provider.default_model,
            extract_model=provider.extract_model or None,
            timeout_seconds=settings.llm_timeout_seconds,
            temperature=settings.llm_temperature,
        )
    return _runtime_from_settings(settings)


def build_client_for_runtime(runtime: LLMRuntime) -> LLMClient:
    return OpenAICompatLLMClient(
        base_url=runtime.base_url,
        api_key=runtime.api_key,
        model=runtime.model,
        timeout_seconds=runtime.timeout_seconds,
        temperature=runtime.temperature,
    )


def runtime_status(runtime: LLMRuntime | None) -> LlmStatusOut:
    if runtime is None:
        return LlmStatusOut(enabled=False, source="none")
    return LlmStatusOut(
        enabled=True,
        source="database" if runtime.source == "database" else "environment",
        provider_id=runtime.provider_id,
        display_name=runtime.display_name or runtime.provider_id,
        model=runtime.model,
        extract_model=runtime.extract_model,
    )
