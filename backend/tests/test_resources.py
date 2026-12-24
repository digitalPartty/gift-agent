from collections.abc import AsyncIterator
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID, uuid4

import httpx
import pytest
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.security import decrypt_secret, encrypt_secret, generate_token, hash_token
from app.db.models import (
    LlmProvider,
    SearchProvider,
    User,
    UserLlmConfig,
    UserSearchConfig,
    UserSession,
)
from app.db.session import engine, get_session
from app.main import app
from app.schemas.llm import LlmModelOption
from app.schemas.resources import UserLlmConfigCreate, UserSearchConfigCreate
from app.services import llm_providers as llm_provider_service
from app.services import resources as resource_service
from app.services.llm_providers import mask_api_key

pytestmark = pytest.mark.integration

ADMIN_HEADERS = {"X-Admin-Token": "test-admin-key"}


@pytest.fixture
async def db_session() -> AsyncIterator[AsyncSession]:
    """Run each test in an outer transaction and roll back every write at teardown."""
    async with engine.connect() as connection:
        transaction = await connection.begin()
        session = AsyncSession(
            bind=connection,
            join_transaction_mode="create_savepoint",
            expire_on_commit=False,
        )
        try:
            yield session
        finally:
            await session.close()
            await transaction.rollback()
    await engine.dispose()


@pytest.fixture
async def client(db_session: AsyncSession) -> AsyncIterator[httpx.AsyncClient]:
    async def override_get_session() -> AsyncIterator[AsyncSession]:
        yield db_session

    app.dependency_overrides[get_session] = override_get_session
    transport = httpx.ASGITransport(app=app)
    try:
        async with httpx.AsyncClient(
            transport=transport,
            base_url="http://testserver",
            trust_env=False,
            timeout=30,
        ) as async_client:
            yield async_client
    finally:
        app.dependency_overrides.pop(get_session, None)


def make_settings(**overrides: Any) -> Settings:
    values: dict[str, Any] = {
        "llm_api_key": "env-llm-key",
        "llm_base_url": "https://env.example/v1",
        "llm_model": "env-model",
        "llm_timeout_seconds": 11.0,
        "llm_temperature": 0.25,
        "firecrawl_api_key": "env-search-key",
        "web_search_timeout_seconds": 13.0,
    }
    values.update(overrides)
    return Settings(**values)


async def make_user(
    session: AsyncSession,
    *,
    platform_llm: bool = False,
    platform_search: bool = False,
) -> tuple[User, dict[str, str]]:
    user = User(
        email=f"resources-{uuid4().hex}@example.test",
        password_hash="test-password-hash",
        display_name="Resources User",
        platform_llm_enabled=platform_llm,
        platform_search_enabled=platform_search,
    )
    session.add(user)
    await session.flush()
    token = generate_token()
    session.add(
        UserSession(
            user_id=user.id,
            token_hash=hash_token(token),
            expires_at=datetime.now(UTC) + timedelta(days=1),
        )
    )
    await session.commit()
    await session.refresh(user)
    return user, {"Authorization": f"Bearer {token}"}


async def make_llm_provider(
    session: AsyncSession,
    *,
    is_active: bool = True,
    api_key: str = "platform-llm-secret",
    provider_id: str | None = None,
) -> LlmProvider:
    provider = LlmProvider(
        provider_id=provider_id or f"platform-llm-{uuid4().hex[:8]}",
        display_name="Platform LLM",
        base_url="https://platform.example/v1",
        api_key=encrypt_secret(api_key),
        models=[{"id": "platform-model"}],
        default_model="platform-model",
        extract_model=None,
        is_active=is_active,
    )
    session.add(provider)
    await session.commit()
    await session.refresh(provider)
    return provider


async def make_search_provider(
    session: AsyncSession,
    *,
    provider: str = "tavily",
    is_active: bool = True,
    api_key: str = "platform-search-secret",
    base_url: str | None = None,
) -> SearchProvider:
    row = SearchProvider(
        provider=provider,
        display_name=f"Platform {provider}",
        api_key=encrypt_secret(api_key) if api_key else "",
        base_url=base_url,
        is_active=is_active,
    )
    session.add(row)
    await session.commit()
    await session.refresh(row)
    return row


async def clear_search_providers(session: AsyncSession, *providers: str) -> None:
    await session.execute(delete(SearchProvider).where(SearchProvider.provider.in_(providers)))
    await session.commit()


@pytest.mark.asyncio
async def test_resolve_user_llm_runtime_uses_only_selected_valid_resource(
    db_session: AsyncSession,
) -> None:
    settings = make_settings()
    user, _ = await make_user(db_session)
    assert await resource_service.resolve_user_llm_runtime(db_session, settings, user) is None

    own = await resource_service.create_user_llm_config(
        db_session,
        user,
        UserLlmConfigCreate(
            display_name="My Model",
            base_url="https://own.example/v1/",
            api_key="own-secret-key",
            model="own-model",
            extract_model="extract-model",
        ),
    )
    runtime = await resource_service.resolve_user_llm_runtime(db_session, settings, user)
    assert runtime is not None
    assert runtime.source == "own"
    assert runtime.provider_id == str(own.id)
    assert runtime.display_name == "My Model"
    assert runtime.base_url == "https://own.example/v1"
    assert runtime.api_key == "own-secret-key"
    assert runtime.model == "own-model"
    assert runtime.extract_model == "extract-model"
    assert runtime.timeout_seconds == 11.0
    assert runtime.temperature == 0.25

    other_user, _ = await make_user(db_session)
    other_config = await resource_service.create_user_llm_config(
        db_session,
        other_user,
        UserLlmConfigCreate(
            display_name="Other Model",
            base_url="https://other.example/v1",
            api_key="other-secret-key",
            model="other-model",
        ),
    )
    user.active_llm_source = "own"
    user.active_llm_id = other_config.id
    await db_session.commit()
    assert await resource_service.resolve_user_llm_runtime(db_session, settings, user) is None

    provider = await make_llm_provider(db_session, is_active=True, api_key="platform-secret")
    user.active_llm_source = "platform"
    user.active_llm_id = provider.id
    user.platform_llm_enabled = False
    await db_session.commit()
    assert await resource_service.resolve_user_llm_runtime(db_session, settings, user) is None

    user.platform_llm_enabled = True
    await db_session.commit()
    runtime = await resource_service.resolve_user_llm_runtime(db_session, settings, user)
    assert runtime is not None
    assert runtime.source == "platform"
    assert runtime.provider_id == provider.provider_id
    assert runtime.display_name == "Platform LLM"
    assert runtime.base_url == "https://platform.example/v1"
    assert runtime.api_key == "platform-secret"
    assert runtime.model == "platform-model"
    assert runtime.extract_model is None
    assert runtime.timeout_seconds == 11.0
    assert runtime.temperature == 0.25

    provider.is_active = False
    await db_session.commit()
    assert await resource_service.resolve_user_llm_runtime(db_session, settings, user) is None

    provider.is_active = True
    provider.api_key = "legacy-plaintext-key"
    await db_session.commit()
    runtime = await resource_service.resolve_user_llm_runtime(db_session, settings, user)
    assert runtime is not None and runtime.api_key == "legacy-plaintext-key"

    user.active_llm_source = "environment"
    await db_session.commit()
    assert await resource_service.resolve_user_llm_runtime(db_session, settings, user) is None


@pytest.mark.asyncio
async def test_resolve_user_search_runtime_uses_only_selected_valid_resource(
    db_session: AsyncSession,
) -> None:
    settings = make_settings()
    await clear_search_providers(db_session, "serper")
    user, _ = await make_user(db_session)
    assert await resource_service.resolve_user_search_runtime(db_session, settings, user) is None

    await resource_service.create_user_search_config(
        db_session,
        user,
        UserSearchConfigCreate(
            provider="tavily",
            display_name="My Tavily",
            api_key="tv-secret",
        ),
    )
    runtime = await resource_service.resolve_user_search_runtime(db_session, settings, user)
    assert runtime is not None
    assert runtime.provider == "tavily"
    assert runtime.api_key == "tv-secret"
    assert runtime.base_url is None
    assert runtime.timeout_seconds == 13.0

    searx = await resource_service.create_user_search_config(
        db_session,
        user,
        UserSearchConfigCreate(
            provider="searxng",
            display_name="My SearXNG",
            base_url="https://searx.example/",
        ),
    )
    await resource_service.activate_user_search_config(db_session, user, searx.id)
    runtime = await resource_service.resolve_user_search_runtime(db_session, settings, user)
    assert runtime is not None
    assert runtime.provider == "searxng"
    assert runtime.api_key == ""
    assert runtime.base_url == "https://searx.example"

    other_user, _ = await make_user(db_session)
    other_config = await resource_service.create_user_search_config(
        db_session,
        other_user,
        UserSearchConfigCreate(
            provider="serper",
            display_name="Other Serper",
            api_key="other-serper-secret",
        ),
    )
    user.active_search_source = "own"
    user.active_search_id = other_config.id
    await db_session.commit()
    assert await resource_service.resolve_user_search_runtime(db_session, settings, user) is None

    platform = await make_search_provider(
        db_session,
        provider="serper",
        is_active=True,
        api_key="platform-serper-secret",
    )
    user.active_search_source = "platform"
    user.active_search_id = platform.id
    user.platform_search_enabled = False
    await db_session.commit()
    assert await resource_service.resolve_user_search_runtime(db_session, settings, user) is None

    user.platform_search_enabled = True
    await db_session.commit()
    runtime = await resource_service.resolve_user_search_runtime(db_session, settings, user)
    assert runtime is not None
    assert runtime.provider == "serper"
    assert runtime.api_key == "platform-serper-secret"
    assert runtime.base_url is None

    platform.is_active = False
    await db_session.commit()
    assert await resource_service.resolve_user_search_runtime(db_session, settings, user) is None

    platform.is_active = True
    platform.api_key = "legacy-search-key"
    await db_session.commit()
    runtime = await resource_service.resolve_user_search_runtime(db_session, settings, user)
    assert runtime is not None and runtime.api_key == "legacy-search-key"

    user.active_search_source = "own"
    user.active_search_id = searx.id
    searx.base_url = None
    await db_session.commit()
    assert await resource_service.resolve_user_search_runtime(db_session, settings, user) is None

    user.active_search_source = "platform"
    user.active_search_id = None
    await db_session.commit()
    assert await resource_service.resolve_user_search_runtime(db_session, settings, user) is None


@pytest.mark.asyncio
async def test_admin_llm_provider_keys_are_encrypted_masked_and_decrypted_for_probe(
    client: httpx.AsyncClient,
    db_session: AsyncSession,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    plain_key = "sk-pytest-1234567890abcdef"
    provider_id = f"pytest-gateway-{uuid4().hex[:8]}"
    payload = {
        "provider_id": provider_id,
        "display_name": "Pytest Gateway",
        "base_url": "https://gateway.example/v1",
        "api_protocol": "openai-completions",
        "api_key": plain_key,
        "models": [{"id": "model-a", "display_name": "Model A"}],
        "default_model": "model-a",
    }
    created = await client.post("/api/admin/llm/providers", headers=ADMIN_HEADERS, json=payload)
    assert created.status_code == 201
    body = created.json()
    if not body["is_active"]:
        activated = await client.post(
            f"/api/admin/llm/providers/{body['id']}/activate",
            headers=ADMIN_HEADERS,
        )
        assert activated.status_code == 200
        body = activated.json()
    assert body["is_active"] is True
    assert body["api_key_set"] is True
    assert body["api_key_masked"] == mask_api_key(plain_key)
    assert plain_key not in created.text
    assert "api_key" not in body

    row = await db_session.scalar(select(LlmProvider).where(LlmProvider.id == UUID(body["id"])))
    assert row is not None
    assert row.api_key.startswith("enc:v1:")
    assert plain_key not in row.api_key
    assert decrypt_secret(row.api_key) == plain_key

    new_key = "sk-updated-1234567890abcdef"
    patched = await client.patch(
        f"/api/admin/llm/providers/{body['id']}",
        headers=ADMIN_HEADERS,
        json={"api_key": new_key},
    )
    assert patched.status_code == 200
    assert new_key not in patched.text
    await db_session.refresh(row)
    assert decrypt_secret(row.api_key) == new_key
    row.updated_at = datetime.now(UTC) + timedelta(days=1)
    await db_session.commit()

    seen: dict[str, str] = {}

    async def fake_probe(base_url: str, api_key: str) -> list[LlmModelOption]:
        seen["base_url"] = base_url
        seen["api_key"] = api_key
        return [LlmModelOption(id="probe-model")]

    monkeypatch.setattr(llm_provider_service, "probe_models", fake_probe)
    probed = await client.post(
        "/api/admin/llm/probe",
        headers=ADMIN_HEADERS,
        json={"base_url": payload["base_url"], "provider_id": body["id"]},
    )
    assert probed.status_code == 200
    assert seen == {"base_url": payload["base_url"], "api_key": new_key}

    status_response = await client.get("/api/admin/llm/status", headers=ADMIN_HEADERS)
    assert status_response.status_code == 200
    assert status_response.json()["enabled"] is True
    assert status_response.json()["source"] == "database"
    runtime = await llm_provider_service.resolve_llm_runtime(db_session, make_settings())
    assert runtime is not None and runtime.api_key == new_key

    row.api_key = "legacy-plaintext-key"
    await db_session.commit()
    legacy_out = llm_provider_service.provider_to_out(row)
    assert legacy_out.api_key_set is True
    assert legacy_out.api_key_masked == mask_api_key("legacy-plaintext-key")
    legacy_runtime = await llm_provider_service.resolve_llm_runtime(db_session, make_settings())
    assert legacy_runtime is not None and legacy_runtime.api_key == "legacy-plaintext-key"

    second_payload = {
        **payload,
        "provider_id": f"pytest-gateway-two-{uuid4().hex[:8]}",
        "display_name": "Second Gateway",
        "api_key": "sk-second-1234567890abcdef",
    }
    second = await client.post(
        "/api/admin/llm/providers", headers=ADMIN_HEADERS, json=second_payload
    )
    assert second.status_code == 201
    assert second.json()["is_active"] is False
    activated = await client.post(
        f"/api/admin/llm/providers/{second.json()['id']}/activate",
        headers=ADMIN_HEADERS,
    )
    assert activated.status_code == 200
    assert activated.json()["is_active"] is True
    await db_session.refresh(row)
    assert row.is_active is True
    disabled = await client.patch(
        f"/api/admin/llm/providers/{second.json()['id']}",
        headers=ADMIN_HEADERS,
        json={"is_active": False},
    )
    assert disabled.status_code == 200
    assert disabled.json()["is_active"] is False


@pytest.mark.asyncio
async def test_user_resources_crud_activation_encryption_and_readiness(
    client: httpx.AsyncClient,
    db_session: AsyncSession,
) -> None:
    _, headers = await make_user(db_session)
    assert (await client.get("/api/me/resources")).status_code == 401
    assert (await client.get("/api/me/readiness")).status_code == 401

    initial = await client.get("/api/me/resources", headers=headers)
    assert initial.status_code == 200
    initial_body = initial.json()
    assert initial_body["llm_configs"] == []
    assert initial_body["search_configs"] == []
    assert initial_body["platform_llms"] == []
    assert initial_body["platform_searches"] == []
    assert initial_body["platform_llm_enabled"] is False
    assert initial_body["platform_search_enabled"] is False
    assert initial_body["active_llm"] is None
    assert initial_body["active_search"] is None
    assert initial_body["readiness"]["llm"]["ready"] is False
    assert initial_body["readiness"]["llm"]["reason"]
    assert initial_body["readiness"]["search"]["ready"] is False
    assert initial_body["readiness"]["search"]["reason"]
    assert initial_body["readiness"]["chat_ready"] is False
    assert initial_body["readiness"]["recommendation_ready"] is False

    llm_key = "sk-user-secret-1234567890"
    llm_payload = {
        "display_name": "My OpenAI",
        "base_url": "https://api.example/v1/",
        "api_key": llm_key,
        "model": "gpt-test",
        "extract_model": "gpt-mini",
    }
    created = await client.post("/api/me/llm-configs", headers=headers, json=llm_payload)
    assert created.status_code == 201
    llm_body = created.json()
    assert llm_body["base_url"] == "https://api.example/v1"
    assert llm_body["extract_model"] == "gpt-mini"
    assert llm_body["api_key_set"] is True
    assert llm_body["api_key_masked"] == mask_api_key(llm_key)
    assert llm_key not in created.text
    assert "api_key" not in llm_body

    llm_row = await db_session.scalar(
        select(UserLlmConfig).where(UserLlmConfig.id == UUID(llm_body["id"]))
    )
    assert llm_row is not None
    assert llm_row.api_key.startswith("enc:v1:")
    assert llm_key not in llm_row.api_key
    assert decrypt_secret(llm_row.api_key) == llm_key

    resources = (await client.get("/api/me/resources", headers=headers)).json()
    assert [config["id"] for config in resources["llm_configs"]] == [llm_body["id"]]
    assert resources["active_llm"] == {"source": "own", "id": llm_body["id"]}
    assert resources["readiness"]["llm"] == {
        "ready": True,
        "source": "own",
        "label": "My OpenAI",
        "reason": None,
    }
    assert resources["readiness"]["chat_ready"] is True
    assert resources["readiness"]["recommendation_ready"] is False

    second = await client.post(
        "/api/me/llm-configs",
        headers=headers,
        json={
            "display_name": "Second LLM",
            "base_url": "https://second.example/v1",
            "api_key": "sk-second-user-key-123456",
            "model": "second-model",
        },
    )
    assert second.status_code == 201
    second_body = second.json()
    resources = (await client.get("/api/me/resources", headers=headers)).json()
    assert resources["active_llm"]["id"] == llm_body["id"]
    assert len(resources["llm_configs"]) == 2
    activated = await client.post(
        f"/api/me/llm-configs/{second_body['id']}/activate", headers=headers
    )
    assert activated.status_code == 200
    assert activated.json()["id"] == second_body["id"]
    resources = (await client.get("/api/me/resources", headers=headers)).json()
    assert resources["active_llm"] == {"source": "own", "id": second_body["id"]}

    patched = await client.patch(
        f"/api/me/llm-configs/{llm_body['id']}",
        headers=headers,
        json={"display_name": "Renamed LLM", "model": "gpt-test-2"},
    )
    assert patched.status_code == 200
    assert patched.json()["display_name"] == "Renamed LLM"
    assert patched.json()["api_key_masked"] == mask_api_key(llm_key)
    await db_session.refresh(llm_row)
    assert decrypt_secret(llm_row.api_key) == llm_key
    new_llm_key = "sk-new-user-key-1234567890"
    patched = await client.patch(
        f"/api/me/llm-configs/{llm_body['id']}",
        headers=headers,
        json={"api_key": new_llm_key},
    )
    assert patched.status_code == 200
    assert new_llm_key not in patched.text
    await db_session.refresh(llm_row)
    assert decrypt_secret(llm_row.api_key) == new_llm_key
    assert (
        await client.patch(
            f"/api/me/llm-configs/{llm_body['id']}",
            headers=headers,
            json={"base_url": "ftp://not-http.example"},
        )
    ).status_code == 422

    no_url = await client.post(
        "/api/me/search-configs",
        headers=headers,
        json={"provider": "searxng", "display_name": "No URL"},
    )
    assert no_url.status_code == 422
    no_key = await client.post(
        "/api/me/search-configs",
        headers=headers,
        json={"provider": "tavily", "display_name": "No Key"},
    )
    assert no_key.status_code == 422

    searx = await client.post(
        "/api/me/search-configs",
        headers=headers,
        json={
            "provider": "searxng",
            "display_name": "Local Search",
            "base_url": "http://127.0.0.1:8888/",
        },
    )
    assert searx.status_code == 201
    searx_body = searx.json()
    assert searx_body["api_key_set"] is False
    assert searx_body["api_key_masked"] == ""
    assert searx_body["base_url"] == "http://127.0.0.1:8888"
    resources = (await client.get("/api/me/resources", headers=headers)).json()
    assert resources["active_search"] == {"source": "own", "id": searx_body["id"]}
    assert resources["readiness"]["search"]["ready"] is True
    assert resources["readiness"]["recommendation_ready"] is True

    search_key = "tv-user-secret-123456"
    tavily = await client.post(
        "/api/me/search-configs",
        headers=headers,
        json={
            "provider": "tavily",
            "display_name": "My Tavily",
            "api_key": search_key,
        },
    )
    assert tavily.status_code == 201
    tavily_body = tavily.json()
    assert tavily_body["api_key_set"] is True
    assert tavily_body["api_key_masked"] == mask_api_key(search_key)
    assert search_key not in tavily.text
    resources = (await client.get("/api/me/resources", headers=headers)).json()
    assert resources["active_search"]["id"] == searx_body["id"]
    assert (
        await client.post(f"/api/me/search-configs/{tavily_body['id']}/activate", headers=headers)
    ).status_code == 200
    resources = (await client.get("/api/me/resources", headers=headers)).json()
    assert resources["active_search"] == {"source": "own", "id": tavily_body["id"]}
    assert resources["readiness"]["search"]["label"] == "My Tavily"

    tavily_row = await db_session.scalar(
        select(UserSearchConfig).where(UserSearchConfig.id == UUID(tavily_body["id"]))
    )
    assert tavily_row is not None
    assert tavily_row.api_key.startswith("enc:v1:")
    assert decrypt_secret(tavily_row.api_key) == search_key
    patched = await client.patch(
        f"/api/me/search-configs/{tavily_body['id']}",
        headers=headers,
        json={"display_name": "Tavily Renamed"},
    )
    assert patched.status_code == 200
    await db_session.refresh(tavily_row)
    assert decrypt_secret(tavily_row.api_key) == search_key
    new_search_key = "tv-new-secret-654321"
    patched = await client.patch(
        f"/api/me/search-configs/{tavily_body['id']}",
        headers=headers,
        json={"api_key": new_search_key},
    )
    assert patched.status_code == 200
    assert new_search_key not in patched.text
    await db_session.refresh(tavily_row)
    assert decrypt_secret(tavily_row.api_key) == new_search_key

    switched = await client.patch(
        f"/api/me/search-configs/{tavily_body['id']}",
        headers=headers,
        json={"provider": "firecrawl"},
    )
    assert switched.status_code == 200
    assert switched.json()["provider"] == "firecrawl"
    assert switched.json()["api_key_set"] is False
    assert switched.json()["base_url"] is None
    await db_session.refresh(tavily_row)
    assert tavily_row.api_key == ""

    other_user, _ = await make_user(db_session)
    other_llm = await resource_service.create_user_llm_config(
        db_session,
        other_user,
        UserLlmConfigCreate(
            display_name="Other LLM",
            base_url="https://other.example/v1",
            api_key="other-llm-secret",
            model="other-model",
        ),
    )
    other_search = await resource_service.create_user_search_config(
        db_session,
        other_user,
        UserSearchConfigCreate(
            provider="serper",
            display_name="Other Search",
            api_key="other-search-secret",
        ),
    )
    assert (
        await client.patch(
            f"/api/me/llm-configs/{other_llm.id}",
            headers=headers,
            json={"display_name": "Stolen"},
        )
    ).status_code == 404
    assert (
        await client.delete(f"/api/me/llm-configs/{other_llm.id}", headers=headers)
    ).status_code == 404
    assert (
        await client.post(f"/api/me/llm-configs/{other_llm.id}/activate", headers=headers)
    ).status_code == 404
    assert (
        await client.patch(
            f"/api/me/search-configs/{other_search.id}",
            headers=headers,
            json={"display_name": "Stolen"},
        )
    ).status_code == 404
    assert (
        await client.delete(f"/api/me/search-configs/{other_search.id}", headers=headers)
    ).status_code == 404
    assert (
        await client.post(f"/api/me/search-configs/{other_search.id}/activate", headers=headers)
    ).status_code == 404

    deleted_llm = await client.delete(f"/api/me/llm-configs/{second_body['id']}", headers=headers)
    assert deleted_llm.status_code == 204
    resources = (await client.get("/api/me/resources", headers=headers)).json()
    assert resources["active_llm"] is None
    assert resources["readiness"]["llm"]["ready"] is False
    assert resources["readiness"]["chat_ready"] is False
    assert resources["readiness"]["recommendation_ready"] is False

    deleted_search = await client.delete(
        f"/api/me/search-configs/{tavily_body['id']}", headers=headers
    )
    assert deleted_search.status_code == 204
    resources = (await client.get("/api/me/resources", headers=headers)).json()
    assert resources["active_search"] is None
    assert resources["readiness"]["search"]["ready"] is False
    assert resources["readiness"]["recommendation_ready"] is False

    readiness = await client.get("/api/me/readiness", headers=headers)
    assert readiness.status_code == 200
    assert set(readiness.json()) == {
        "llm",
        "search",
        "chat_ready",
        "recommendation_ready",
    }
    assert readiness.json()["llm"]["ready"] is False
    assert readiness.json()["search"]["ready"] is False


@pytest.mark.asyncio
async def test_platform_resource_selection_and_visibility_require_authorization(
    client: httpx.AsyncClient,
    db_session: AsyncSession,
) -> None:
    await clear_search_providers(db_session, "tavily", "searxng")
    user, headers = await make_user(db_session)
    active_llm = await make_llm_provider(db_session, is_active=True, api_key="platform-llm-secret")
    inactive_llm = await make_llm_provider(
        db_session,
        is_active=False,
        api_key="inactive-llm-secret",
        provider_id="platform-llm-inactive",
    )
    active_search = await make_search_provider(
        db_session,
        provider="tavily",
        is_active=True,
        api_key="platform-tavily-secret",
    )
    inactive_search = await make_search_provider(
        db_session,
        provider="searxng",
        is_active=False,
        api_key="",
        base_url="https://searx.example",
    )

    assert (
        await client.post(f"/api/me/platform/llm/{active_llm.id}/activate", headers=headers)
    ).status_code == 403
    assert (
        await client.post(f"/api/me/platform/search/{active_search.id}/activate", headers=headers)
    ).status_code == 403
    resources = (await client.get("/api/me/resources", headers=headers)).json()
    assert resources["platform_llms"] == []
    assert resources["platform_searches"] == []
    assert resources["platform_llm_enabled"] is False
    assert resources["platform_search_enabled"] is False

    user.platform_llm_enabled = True
    user.platform_search_enabled = True
    await db_session.commit()
    resources = (await client.get("/api/me/resources", headers=headers)).json()
    platform_llms = {item["id"]: item for item in resources["platform_llms"]}
    assert platform_llms[str(active_llm.id)] == {
        "id": str(active_llm.id),
        "provider_id": active_llm.provider_id,
        "display_name": active_llm.display_name,
        "base_url": active_llm.base_url,
        "default_model": active_llm.default_model,
        "extract_model": active_llm.extract_model,
    }
    assert str(inactive_llm.id) not in platform_llms
    platform_searches = {item["id"]: item for item in resources["platform_searches"]}
    assert platform_searches[str(active_search.id)] == {
        "id": str(active_search.id),
        "provider": "tavily",
        "display_name": active_search.display_name,
        "base_url": active_search.base_url,
    }
    assert str(inactive_search.id) not in platform_searches

    selected = await client.post(f"/api/me/platform/llm/{active_llm.id}/activate", headers=headers)
    assert selected.status_code == 204
    resources = (await client.get("/api/me/resources", headers=headers)).json()
    assert resources["active_llm"] == {
        "source": "platform",
        "id": str(active_llm.id),
    }
    assert resources["readiness"]["llm"] == {
        "ready": True,
        "source": "platform",
        "label": active_llm.display_name,
        "reason": None,
    }
    selected_search = await client.post(
        f"/api/me/platform/search/{active_search.id}/activate", headers=headers
    )
    assert selected_search.status_code == 204
    resources = (await client.get("/api/me/resources", headers=headers)).json()
    assert resources["active_search"] == {
        "source": "platform",
        "id": str(active_search.id),
    }
    assert resources["readiness"]["search"]["ready"] is True
    assert resources["readiness"]["recommendation_ready"] is True

    assert (
        await client.post(f"/api/me/platform/llm/{inactive_llm.id}/activate", headers=headers)
    ).status_code == 403
    assert (
        await client.post(f"/api/me/platform/search/{inactive_search.id}/activate", headers=headers)
    ).status_code == 403
    missing_id = uuid4()
    assert (
        await client.post(f"/api/me/platform/llm/{missing_id}/activate", headers=headers)
    ).status_code == 404
    assert (
        await client.post(f"/api/me/platform/search/{missing_id}/activate", headers=headers)
    ).status_code == 404
    assert (
        await client.post(
            f"/api/me/platform/llm/{active_llm.provider_id}/activate", headers=headers
        )
    ).status_code == 422

    user.platform_llm_enabled = False
    user.platform_search_enabled = False
    await db_session.commit()
    resources = (await client.get("/api/me/resources", headers=headers)).json()
    assert resources["platform_llms"] == []
    assert resources["platform_searches"] == []
    assert resources["active_llm"] is None
    assert resources["active_search"] is None
    assert resources["readiness"]["llm"]["ready"] is False
    assert "授权" in resources["readiness"]["llm"]["reason"]
    assert resources["readiness"]["search"]["ready"] is False
    assert "授权" in resources["readiness"]["search"]["reason"]

    user.platform_llm_enabled = True
    user.platform_search_enabled = True
    active_llm.is_active = False
    active_search.is_active = False
    await db_session.commit()
    resources = (await client.get("/api/me/resources", headers=headers)).json()
    assert str(active_llm.id) not in {item["id"] for item in resources["platform_llms"]}
    assert str(active_search.id) not in {item["id"] for item in resources["platform_searches"]}
    assert resources["active_llm"] is None
    assert resources["active_search"] is None
    assert "停用" in resources["readiness"]["llm"]["reason"]
    assert "停用" in resources["readiness"]["search"]["reason"]


@pytest.mark.asyncio
async def test_admin_search_provider_crud_encryption_and_validation(
    client: httpx.AsyncClient,
    db_session: AsyncSession,
) -> None:
    await clear_search_providers(db_session, "tavily", "searxng")
    assert (await client.get("/api/admin/search/providers")).status_code == 401
    initial = await client.get("/api/admin/search/providers", headers=ADMIN_HEADERS)
    assert initial.status_code == 200
    initial_body = initial.json()
    assert initial_body["total"] == len(initial_body["items"])
    baseline_total = initial_body["total"]
    assert not {item["provider"] for item in initial_body["items"]} & {
        "tavily",
        "searxng",
    }

    assert (
        await client.post(
            "/api/admin/search/providers",
            headers=ADMIN_HEADERS,
            json={"provider": "keenable", "display_name": "K", "api_key": "k"},
        )
    ).status_code == 422
    assert (
        await client.post(
            "/api/admin/search/providers",
            headers=ADMIN_HEADERS,
            json={"provider": "searxng", "display_name": "S"},
        )
    ).status_code == 422
    assert (
        await client.post(
            "/api/admin/search/providers",
            headers=ADMIN_HEADERS,
            json={"provider": "tavily", "display_name": "T"},
        )
    ).status_code == 422

    tavily_key = "tv-admin-secret-1234567890"
    created = await client.post(
        "/api/admin/search/providers",
        headers=ADMIN_HEADERS,
        json={
            "provider": "tavily",
            "display_name": "Tavily Admin",
            "api_key": tavily_key,
            "is_active": True,
        },
    )
    assert created.status_code == 201
    body = created.json()
    assert set(body) == {
        "id",
        "provider",
        "display_name",
        "base_url",
        "is_active",
        "api_key_set",
        "api_key_masked",
        "created_at",
        "updated_at",
    }
    assert body["provider"] == "tavily"
    assert body["is_active"] is True
    assert body["api_key_set"] is True
    assert body["api_key_masked"] == mask_api_key(tavily_key)
    assert tavily_key not in created.text
    assert "api_key" not in body

    row = await db_session.scalar(
        select(SearchProvider).where(SearchProvider.id == UUID(body["id"]))
    )
    assert row is not None
    assert row.api_key.startswith("enc:v1:")
    assert tavily_key not in row.api_key
    assert decrypt_secret(row.api_key) == tavily_key

    searx = await client.post(
        "/api/admin/search/providers",
        headers=ADMIN_HEADERS,
        json={
            "provider": "searxng",
            "display_name": "SearXNG Admin",
            "base_url": "https://searx.example/",
        },
    )
    assert searx.status_code == 201
    searx_body = searx.json()
    assert searx_body["is_active"] is False
    assert searx_body["api_key_set"] is False
    assert searx_body["api_key_masked"] == ""
    assert searx_body["base_url"] == "https://searx.example"

    duplicate = await client.post(
        "/api/admin/search/providers",
        headers=ADMIN_HEADERS,
        json={
            "provider": "tavily",
            "display_name": "Duplicate",
            "api_key": "another-key",
        },
    )
    assert duplicate.status_code == 409

    listed = await client.get("/api/admin/search/providers", headers=ADMIN_HEADERS)
    assert listed.status_code == 200
    listed_body = listed.json()
    assert listed_body["total"] == baseline_total + 2
    assert {item["provider"] for item in listed_body["items"]} >= {
        "tavily",
        "searxng",
    }
    assert tavily_key not in listed.text

    patched = await client.patch(
        f"/api/admin/search/providers/{body['id']}",
        headers=ADMIN_HEADERS,
        json={"display_name": "Tavily Renamed", "is_active": False},
    )
    assert patched.status_code == 200
    assert patched.json()["display_name"] == "Tavily Renamed"
    assert patched.json()["is_active"] is False
    assert patched.json()["api_key_masked"] == mask_api_key(tavily_key)
    await db_session.refresh(row)
    assert decrypt_secret(row.api_key) == tavily_key

    new_key = "tv-admin-new-secret-0987654321"
    patched = await client.patch(
        f"/api/admin/search/providers/{body['id']}",
        headers=ADMIN_HEADERS,
        json={"api_key": new_key, "is_active": True},
    )
    assert patched.status_code == 200
    assert new_key not in patched.text
    await db_session.refresh(row)
    assert decrypt_secret(row.api_key) == new_key
    assert row.is_active is True

    assert (
        await client.patch(
            f"/api/admin/search/providers/{searx_body['id']}",
            headers=ADMIN_HEADERS,
            json={"base_url": None},
        )
    ).status_code == 422
    patched_searx = await client.patch(
        f"/api/admin/search/providers/{searx_body['id']}",
        headers=ADMIN_HEADERS,
        json={"base_url": "http://searx.local:8080/", "is_active": True},
    )
    assert patched_searx.status_code == 200
    assert patched_searx.json()["base_url"] == "http://searx.local:8080"
    assert patched_searx.json()["is_active"] is True

    listed = (await client.get("/api/admin/search/providers", headers=ADMIN_HEADERS)).json()
    active_by_provider = {
        item["provider"]: item["is_active"]
        for item in listed["items"]
        if item["provider"] in {"tavily", "searxng"}
    }
    assert active_by_provider == {"tavily": True, "searxng": True}

    deleted = await client.delete(
        f"/api/admin/search/providers/{body['id']}", headers=ADMIN_HEADERS
    )
    assert deleted.status_code == 204
    assert (
        await client.delete(f"/api/admin/search/providers/{body['id']}", headers=ADMIN_HEADERS)
    ).status_code == 404
    remaining = (await client.get("/api/admin/search/providers", headers=ADMIN_HEADERS)).json()
    assert remaining["total"] == baseline_total + 1
    remaining_providers = {item["provider"] for item in remaining["items"]}
    assert "searxng" in remaining_providers
    assert "tavily" not in remaining_providers
