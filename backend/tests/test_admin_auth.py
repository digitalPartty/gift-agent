import pytest
from fastapi import HTTPException

from app.api.deps import require_admin
from app.core.config import Settings


@pytest.mark.asyncio
async def test_admin_auth_accepts_bearer_and_header():
    settings = Settings(admin_api_key="secret")
    await require_admin(authorization="Bearer secret", x_admin_token=None, settings=settings)
    await require_admin(authorization=None, x_admin_token="secret", settings=settings)


@pytest.mark.asyncio
async def test_admin_auth_rejects_missing_or_wrong_token():
    settings = Settings(admin_api_key="secret")
    with pytest.raises(HTTPException) as missing:
        await require_admin(authorization=None, x_admin_token=None, settings=settings)
    assert missing.value.status_code == 401
    with pytest.raises(HTTPException) as wrong:
        await require_admin(authorization=None, x_admin_token="wrong", settings=settings)
    assert wrong.value.status_code == 401


@pytest.mark.asyncio
async def test_admin_auth_is_unavailable_without_configuration():
    with pytest.raises(HTTPException) as error:
        await require_admin(
            authorization=None, x_admin_token="anything", settings=Settings(admin_api_key="")
        )
    assert error.value.status_code == 503
