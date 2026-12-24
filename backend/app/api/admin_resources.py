from uuid import UUID

from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_admin
from app.db.session import get_session
from app.schemas.resources import (
    SearchProviderCreate,
    SearchProviderList,
    SearchProviderOut,
    SearchProviderUpdate,
)
from app.services import resources as resource_service

router = APIRouter(
    prefix="/api/admin/search",
    tags=["admin"],
    dependencies=[Depends(require_admin)],
)


@router.get("/providers", response_model=SearchProviderList)
async def list_search_providers(
    session: AsyncSession = Depends(get_session),
) -> SearchProviderList:
    providers = await resource_service.list_search_providers(session)
    return SearchProviderList(
        items=[resource_service.search_provider_to_out(provider) for provider in providers],
        total=len(providers),
    )


@router.post(
    "/providers",
    response_model=SearchProviderOut,
    status_code=status.HTTP_201_CREATED,
)
async def create_search_provider(
    payload: SearchProviderCreate,
    session: AsyncSession = Depends(get_session),
) -> SearchProviderOut:
    provider = await resource_service.create_search_provider(session, payload)
    return resource_service.search_provider_to_out(provider)


@router.patch("/providers/{provider_key}", response_model=SearchProviderOut)
async def update_search_provider(
    provider_key: UUID,
    payload: SearchProviderUpdate,
    session: AsyncSession = Depends(get_session),
) -> SearchProviderOut:
    provider = await resource_service.update_search_provider(session, provider_key, payload)
    return resource_service.search_provider_to_out(provider)


@router.delete("/providers/{provider_key}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_search_provider(
    provider_key: UUID,
    session: AsyncSession = Depends(get_session),
) -> None:
    await resource_service.delete_search_provider(session, provider_key)
