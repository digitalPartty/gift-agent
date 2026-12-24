from uuid import UUID

from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.db.models import User
from app.db.session import get_session
from app.schemas.resources import (
    ReadinessOut,
    ResourcesOut,
    UserLlmConfigCreate,
    UserLlmConfigOut,
    UserLlmConfigUpdate,
    UserSearchConfigCreate,
    UserSearchConfigOut,
    UserSearchConfigUpdate,
)
from app.services import resources as resource_service

router = APIRouter(
    prefix="/api/me",
    tags=["me"],
)


@router.get("/resources", response_model=ResourcesOut)
async def get_resources(
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
) -> ResourcesOut:
    return await resource_service.get_resources(session, user)


@router.get("/readiness", response_model=ReadinessOut)
async def get_readiness(
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
) -> ReadinessOut:
    return await resource_service.get_readiness(session, user)


@router.post(
    "/llm-configs",
    response_model=UserLlmConfigOut,
    status_code=status.HTTP_201_CREATED,
)
async def create_llm_config(
    payload: UserLlmConfigCreate,
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
) -> UserLlmConfigOut:
    config = await resource_service.create_user_llm_config(session, user, payload)
    return resource_service.user_llm_config_to_out(config)


@router.patch("/llm-configs/{config_id}", response_model=UserLlmConfigOut)
async def update_llm_config(
    config_id: UUID,
    payload: UserLlmConfigUpdate,
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
) -> UserLlmConfigOut:
    config = await resource_service.update_user_llm_config(session, user, config_id, payload)
    return resource_service.user_llm_config_to_out(config)


@router.delete("/llm-configs/{config_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_llm_config(
    config_id: UUID,
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
) -> None:
    await resource_service.delete_user_llm_config(session, user, config_id)


@router.post(
    "/llm-configs/{config_id}/activate",
    response_model=UserLlmConfigOut,
)
async def activate_llm_config(
    config_id: UUID,
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
) -> UserLlmConfigOut:
    config = await resource_service.activate_user_llm_config(session, user, config_id)
    return resource_service.user_llm_config_to_out(config)


@router.post(
    "/search-configs",
    response_model=UserSearchConfigOut,
    status_code=status.HTTP_201_CREATED,
)
async def create_search_config(
    payload: UserSearchConfigCreate,
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
) -> UserSearchConfigOut:
    config = await resource_service.create_user_search_config(session, user, payload)
    return resource_service.user_search_config_to_out(config)


@router.patch("/search-configs/{config_id}", response_model=UserSearchConfigOut)
async def update_search_config(
    config_id: UUID,
    payload: UserSearchConfigUpdate,
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
) -> UserSearchConfigOut:
    config = await resource_service.update_user_search_config(session, user, config_id, payload)
    return resource_service.user_search_config_to_out(config)


@router.delete("/search-configs/{config_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_search_config(
    config_id: UUID,
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
) -> None:
    await resource_service.delete_user_search_config(session, user, config_id)


@router.post(
    "/search-configs/{config_id}/activate",
    response_model=UserSearchConfigOut,
)
async def activate_search_config(
    config_id: UUID,
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
) -> UserSearchConfigOut:
    config = await resource_service.activate_user_search_config(session, user, config_id)
    return resource_service.user_search_config_to_out(config)


@router.post(
    "/platform/llm/{provider_id}/activate",
    status_code=status.HTTP_204_NO_CONTENT,
)
async def activate_platform_llm(
    provider_id: UUID,
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
) -> None:
    await resource_service.select_platform_llm(session, user, provider_id)


@router.post(
    "/platform/search/{provider_id}/activate",
    status_code=status.HTTP_204_NO_CONTENT,
)
async def activate_platform_search(
    provider_id: UUID,
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
) -> None:
    await resource_service.select_platform_search(session, user, provider_id)
