from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_admin
from app.core.config import get_settings
from app.db.session import get_session
from app.schemas.llm import (
    LlmProbeIn,
    LlmProbeOut,
    LlmProviderCreate,
    LlmProviderList,
    LlmProviderOut,
    LlmProviderUpdate,
    LlmStatusOut,
)
from app.services import llm_providers as provider_service
from app.services.llm_providers import LLMProbeError

router = APIRouter(
    prefix="/api/admin/llm",
    tags=["admin"],
    dependencies=[Depends(require_admin)],
)


@router.get("/status", response_model=LlmStatusOut)
async def llm_status(session: AsyncSession = Depends(get_session)) -> LlmStatusOut:
    runtime = await provider_service.resolve_llm_runtime(session, get_settings())
    return provider_service.runtime_status(runtime)


@router.get("/providers", response_model=LlmProviderList)
async def list_providers(session: AsyncSession = Depends(get_session)) -> LlmProviderList:
    providers = await provider_service.list_providers(session)
    return LlmProviderList(
        items=[provider_service.provider_to_out(provider) for provider in providers],
        total=len(providers),
    )


@router.post("/providers", response_model=LlmProviderOut, status_code=status.HTTP_201_CREATED)
async def create_provider(
    payload: LlmProviderCreate, session: AsyncSession = Depends(get_session)
) -> LlmProviderOut:
    provider = await provider_service.create_provider(session, payload)
    return provider_service.provider_to_out(provider)


@router.patch("/providers/{provider_key}", response_model=LlmProviderOut)
async def update_provider(
    provider_key: UUID,
    payload: LlmProviderUpdate,
    session: AsyncSession = Depends(get_session),
) -> LlmProviderOut:
    provider = await provider_service.update_provider(session, provider_key, payload)
    return provider_service.provider_to_out(provider)


@router.post("/providers/{provider_key}/activate", response_model=LlmProviderOut)
async def activate_provider(
    provider_key: UUID, session: AsyncSession = Depends(get_session)
) -> LlmProviderOut:
    provider = await provider_service.activate_provider(session, provider_key)
    return provider_service.provider_to_out(provider)


@router.delete("/providers/{provider_key}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_provider(provider_key: UUID, session: AsyncSession = Depends(get_session)) -> None:
    await provider_service.delete_provider(session, provider_key)


@router.post("/probe", response_model=LlmProbeOut)
async def probe_models(
    payload: LlmProbeIn, session: AsyncSession = Depends(get_session)
) -> LlmProbeOut:
    api_key = payload.api_key.strip()
    if not api_key and payload.provider_id is not None:
        stored = await provider_service.get_provider(session, payload.provider_id)
        api_key = provider_service.provider_api_key(stored)
    if not api_key:
        raise HTTPException(status_code=400, detail="请填写 API 密钥")
    try:
        items = await provider_service.probe_models(payload.base_url, api_key)
    except LLMProbeError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return LlmProbeOut(items=items)
