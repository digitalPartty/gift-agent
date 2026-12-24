from collections.abc import AsyncIterator
from datetime import UTC, datetime
from typing import Any
from uuid import UUID, uuid4

import httpx
import pytest
from fastapi import Request
from sqlalchemy import delete
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.db.models import (
    Conversation,
    Gift,
    LlmProvider,
    Recipient,
    Recommendation,
    User,
)
from app.db.session import engine, get_session
from app.integrations.llm import LLMError
from app.main import app
from app.services import conversation as conversation_service
from app.services.llm_providers import LLMRuntime

pytestmark = pytest.mark.integration

HEADERS_B = {"X-Test-User": "b"}


class FailingLLMClient:
    async def complete_json(
        self, *, system: str, user: str, model: str | None = None
    ) -> dict[str, Any]:
        raise LLMError("simulated llm failure")


async def fake_user_llm_runtime(_session: object, _settings: object, _user: object) -> LLMRuntime:
    return LLMRuntime(
        source="user",
        provider_id="test-user-config",
        display_name="Test User Config",
        base_url="https://gateway.example/v1",
        api_key="test-key",
        model="test-model",
        extract_model=None,
        timeout_seconds=30.0,
        temperature=0.2,
    )


@pytest.fixture
async def db_session() -> AsyncIterator[AsyncSession]:
    async with engine.connect() as connection:
        transaction = await connection.begin()
        session = AsyncSession(
            bind=connection,
            join_transaction_mode="create_savepoint",
            expire_on_commit=False,
        )
        try:
            await session.execute(delete(LlmProvider))
            await session.commit()
            yield session
        finally:
            await session.close()
            await transaction.rollback()
    await engine.dispose()


@pytest.fixture
async def users(db_session: AsyncSession) -> dict[str, User]:
    created: dict[str, User] = {}
    for key in ("a", "b"):
        user = User(
            email=f"user-{key}-{uuid4().hex}@example.test",
            password_hash="!test",
            display_name=key.upper(),
            email_verified_at=datetime.now(UTC),
        )
        db_session.add(user)
        created[key] = user
    await db_session.commit()
    return created


@pytest.fixture
async def client(
    db_session: AsyncSession,
    users: dict[str, User],
    monkeypatch: pytest.MonkeyPatch,
) -> AsyncIterator[httpx.AsyncClient]:
    async def override_get_session() -> AsyncIterator[AsyncSession]:
        yield db_session

    async def override_get_current_user(request: Request) -> User:
        return users[request.headers.get("X-Test-User", "a")]

    monkeypatch.setattr(conversation_service, "resolve_user_llm_runtime", fake_user_llm_runtime)
    monkeypatch.setattr(
        conversation_service,
        "build_client_for_runtime",
        lambda _runtime: FailingLLMClient(),
    )
    app.dependency_overrides[get_session] = override_get_session
    app.dependency_overrides[get_current_user] = override_get_current_user
    transport = httpx.ASGITransport(app=app)
    try:
        async with httpx.AsyncClient(
            transport=transport, base_url="http://testserver", trust_env=False, timeout=30
        ) as async_client:
            yield async_client
    finally:
        app.dependency_overrides.pop(get_session, None)
        app.dependency_overrides.pop(get_current_user, None)


@pytest.fixture
async def anon_client(db_session: AsyncSession) -> AsyncIterator[httpx.AsyncClient]:
    async def override_get_session() -> AsyncIterator[AsyncSession]:
        yield db_session

    app.dependency_overrides[get_session] = override_get_session
    app.dependency_overrides.pop(get_current_user, None)
    transport = httpx.ASGITransport(app=app)
    try:
        async with httpx.AsyncClient(
            transport=transport, base_url="http://testserver", trust_env=False, timeout=30
        ) as async_client:
            yield async_client
    finally:
        app.dependency_overrides.pop(get_session, None)


async def create_conversation(
    client: httpx.AsyncClient,
    *,
    headers: dict[str, str] | None = None,
    **payload: Any,
) -> dict[str, Any]:
    response = await client.post("/api/conversations", json=payload, headers=headers or {})
    assert response.status_code == 201, response.text
    return response.json()


async def test_conversation_isolation_and_rename(client: httpx.AsyncClient) -> None:
    conversation = await create_conversation(client, title="A 的对话")
    conversation_id = conversation["id"]

    b_list = await client.get("/api/conversations", headers=HEADERS_B)
    assert b_list.status_code == 200
    assert b_list.json()["total"] == 0
    assert (
        await client.get(f"/api/conversations/{conversation_id}", headers=HEADERS_B)
    ).status_code == 404
    assert (
        await client.patch(
            f"/api/conversations/{conversation_id}",
            json={"title": "B 改名"},
            headers=HEADERS_B,
        )
    ).status_code == 404
    assert (
        await client.post(
            f"/api/conversations/{conversation_id}/messages",
            json={"content": "B 发消息"},
            headers=HEADERS_B,
        )
    ).status_code == 404
    assert (
        await client.post(
            f"/api/conversations/{conversation_id}/recommendations", headers=HEADERS_B
        )
    ).status_code == 404
    assert (
        await client.delete(f"/api/conversations/{conversation_id}", headers=HEADERS_B)
    ).status_code == 404

    detail = await client.get(f"/api/conversations/{conversation_id}")
    assert detail.status_code == 200
    assert detail.json()["title"] == "A 的对话"

    renamed = await client.patch(
        f"/api/conversations/{conversation_id}", json={"title": "  A 的新标题  "}
    )
    assert renamed.status_code == 200
    assert renamed.json()["title"] == "A 的新标题"
    assert (await client.get(f"/api/conversations/{conversation_id}")).json()[
        "title"
    ] == "A 的新标题"
    assert (
        await client.patch(f"/api/conversations/{conversation_id}", json={"title": "   "})
    ).status_code == 422

    a_list = await client.get("/api/conversations")
    assert a_list.json()["total"] == 1
    assert a_list.json()["items"][0]["title"] == "A 的新标题"

    assert (await client.delete(f"/api/conversations/{conversation_id}")).status_code == 204
    assert (await client.get(f"/api/conversations/{conversation_id}")).status_code == 404


async def test_unauthenticated_user_endpoints_return_401(
    anon_client: httpx.AsyncClient,
) -> None:
    checks = [
        ("get", "/api/conversations"),
        ("post", "/api/conversations"),
        ("get", "/api/me/recipients"),
        ("get", "/api/me/favorites"),
        ("get", "/api/gifts"),
        ("get", f"/api/gifts/{uuid4()}"),
    ]
    for method, path in checks:
        if method == "post":
            response = await anon_client.post(path, json={})
        else:
            response = await anon_client.get(path)
        assert response.status_code == 401, (method, path, response.text)


async def test_recipient_reuse_and_auto_writeback(
    client: httpx.AsyncClient, db_session: AsyncSession, users: dict[str, User]
) -> None:
    profile = {
        "recipient_name": "小周",
        "relation": "partner",
        "occasion": "birthday",
        "occasion_text": "生日",
        "budget_min": None,
        "budget_max": 500,
        "interests": ["摄影"],
        "traits": [],
        "already_has": [],
        "taboos": [],
        "wishes": [],
        "gift_style": [],
        "gift_goal": "表达心意",
    }
    created = await client.post(
        "/api/me/recipients",
        json={"name": "小周", "relation": "partner", "profile": profile},
    )
    assert created.status_code == 201
    recipient_id = created.json()["id"]
    stored = await db_session.get(Recipient, UUID(recipient_id))
    assert stored is not None and stored.user_id == users["a"].id

    assert (
        await client.get(f"/api/me/recipients/{recipient_id}", headers=HEADERS_B)
    ).status_code == 404
    assert (
        await client.patch(
            f"/api/me/recipients/{recipient_id}",
            json={"name": "B 改"},
            headers=HEADERS_B,
        )
    ).status_code == 404
    assert (
        await client.delete(f"/api/me/recipients/{recipient_id}", headers=HEADERS_B)
    ).status_code == 404
    assert (await client.get("/api/me/recipients", headers=HEADERS_B)).json()["total"] == 0

    conversation = await create_conversation(client, recipient_id=recipient_id)
    conversation_id = conversation["id"]
    assert conversation["recipient_id"] == recipient_id
    assert conversation["stage"] == "ready"
    field_ids = {field["id"] for field in conversation["brief"]["fields"]}
    assert {"name", "relation", "occasion", "budget", "goal", "photography"} <= field_ids
    assert (
        await client.post(
            "/api/conversations", json={"recipient_id": recipient_id}, headers=HEADERS_B
        )
    ).status_code == 404

    reply = await client.post(
        f"/api/conversations/{conversation_id}/messages",
        json={"content": "预算改成 800 以内，她喜欢摄影"},
    )
    assert reply.status_code == 200
    updated = await client.get(f"/api/me/recipients/{recipient_id}")
    assert updated.status_code == 200
    assert updated.json()["profile"]["budget_max"] == 800
    assert updated.json()["profile"]["relation"] == "partner"
    assert updated.json()["profile"]["gift_goal"] == "表达心意"
    assert "摄影" in updated.json()["profile"]["interests"]
    detail = await client.get(f"/api/conversations/{conversation_id}")
    assert detail.json()["recipient_id"] == recipient_id

    second = await create_conversation(client)
    reply2 = await client.post(
        f"/api/conversations/{second['id']}/messages",
        json={"content": "女朋友小周下周生日，预算 500 以内。她喜欢摄影"},
    )
    assert reply2.status_code == 200
    second_detail = await client.get(f"/api/conversations/{second['id']}")
    auto_id = second_detail.json()["recipient_id"]
    assert auto_id and auto_id != recipient_id
    auto_recipient = await client.get(f"/api/me/recipients/{auto_id}")
    assert auto_recipient.status_code == 200
    assert auto_recipient.json()["profile"]["relation"] == "partner"
    assert auto_recipient.json()["profile"]["recipient_name"] == "小周"
    assert (await client.get(f"/api/me/recipients/{auto_id}", headers=HEADERS_B)).status_code == 404
    auto_row = await db_session.get(Recipient, UUID(auto_id))
    assert auto_row is not None and auto_row.user_id == users["a"].id
    assert (await client.get("/api/me/recipients")).json()["total"] == 2
    assert (await client.get("/api/me/recipients", headers=HEADERS_B)).json()["total"] == 0

    assert (await client.delete(f"/api/me/recipients/{recipient_id}")).status_code == 204
    assert (await client.get(f"/api/me/recipients/{recipient_id}")).status_code == 404
    after_delete = await client.get(f"/api/conversations/{conversation_id}")
    assert after_delete.json()["recipient_id"] is None


async def test_conversation_reuses_recipient_columns_when_profile_is_partial(
    client: httpx.AsyncClient,
) -> None:
    created = await client.post(
        "/api/me/recipients",
        json={
            "name": "小周",
            "relation": "partner",
            "profile": {
                "occasion": "birthday",
                "occasion_text": "生日",
                "budget_max": 500,
                "gift_goal": "表达心意",
            },
        },
    )
    assert created.status_code == 201
    conversation = await create_conversation(client, recipient_id=created.json()["id"])
    fields = {field["id"]: field["value"] for field in conversation["brief"]["fields"]}
    assert fields["name"] == "小周"
    assert fields["relation"] == "伴侣"
    assert conversation["brief"]["title"] == "给小周的生日礼物"


async def test_favorites_are_private_and_survive_conversation_delete(
    client: httpx.AsyncClient, db_session: AsyncSession
) -> None:
    conversation = await create_conversation(client)
    conversation_id = conversation["id"]
    stored_conversation = await db_session.get(Conversation, UUID(conversation_id))
    assert stored_conversation is not None

    rec = Recommendation(
        conversation_id=stored_conversation.id,
        gift_id=uuid4(),
        position=0,
        gift_name="测试礼物",
        category="实用",
        price=120,
        match_score=4.5,
        reason="测试理由",
        caution="测试注意",
        evidence={
            "phrase": "摄影",
            "source_id": "photography",
            "verification": {
                "source_verified": True,
                "price_verified": False,
                "in_stock": True,
                "note": "测试核验",
            },
        },
        tags=["摄影", "实用"],
        source_title="来源标题",
        source_url="https://example.test/rec",
        source_snippet="来源摘要",
    )
    db_session.add(rec)
    await db_session.commit()
    await db_session.refresh(rec)
    rec_id = rec.id

    created = await client.post(
        "/api/me/favorites",
        json={"target_type": "recommendation", "target_id": str(rec_id)},
    )
    assert created.status_code == 201, created.text
    favorite = created.json()
    assert favorite["target_type"] == "recommendation"
    assert favorite["target_id"] == str(rec_id)
    snapshot = favorite["snapshot"]
    assert snapshot["id"] == str(rec_id)
    assert snapshot["conversation_id"] == conversation_id
    assert snapshot["name"] == "测试礼物"
    assert snapshot["price"] == 120
    assert snapshot["tags"] == ["摄影", "实用"]
    assert snapshot["source"] == {
        "title": "来源标题",
        "url": "https://example.test/rec",
        "snippet": "来源摘要",
    }
    assert snapshot["verification"]["note"] == "测试核验"

    again = await client.post(
        "/api/me/favorites",
        json={"target_type": "recommendation", "target_id": str(rec_id)},
    )
    assert again.status_code == 201
    assert again.json()["id"] == favorite["id"]

    assert (
        await client.post(
            "/api/me/favorites",
            json={"target_type": "recommendation", "target_id": str(rec_id)},
            headers=HEADERS_B,
        )
    ).status_code == 404
    assert (await client.get("/api/me/favorites", headers=HEADERS_B)).json()["total"] == 0
    assert (
        await client.delete(f"/api/me/favorites/{favorite['id']}", headers=HEADERS_B)
    ).status_code == 404

    detail = await client.get(f"/api/conversations/{conversation_id}")
    cards = detail.json()["brief"]["recommendations"]
    assert len(cards) == 1
    assert cards[0]["id"] == str(rec_id)
    assert cards[0]["favorite_id"] == favorite["id"]

    listed = await client.get("/api/me/favorites", params={"target_type": "recommendation"})
    assert listed.json()["total"] == 1
    assert listed.json()["items"][0]["id"] == favorite["id"]

    assert (await client.delete(f"/api/conversations/{conversation_id}")).status_code == 204
    assert (await client.get(f"/api/conversations/{conversation_id}")).status_code == 404
    after_conversation_delete = await client.get("/api/me/favorites")
    assert after_conversation_delete.json()["total"] == 1
    assert after_conversation_delete.json()["items"][0]["snapshot"]["name"] == "测试礼物"

    gift = Gift(
        name="礼物库礼物",
        category="实用",
        price=199,
        currency="CNY",
        description="礼物描述",
        tags=["实用"],
        image_url="https://example.test/gift.png",
        buy_url="https://example.test/buy",
        is_active=True,
    )
    inactive = Gift(name="下架礼物", category="其他", price=50, is_active=False)
    db_session.add_all([gift, inactive])
    await db_session.commit()
    await db_session.refresh(gift)
    await db_session.refresh(inactive)

    gift_favorite = await client.post(
        "/api/me/favorites",
        json={"target_type": "gift", "target_id": str(gift.id)},
    )
    assert gift_favorite.status_code == 201, gift_favorite.text
    gift_snapshot = gift_favorite.json()["snapshot"]
    assert gift_snapshot == {
        "id": str(gift.id),
        "name": "礼物库礼物",
        "category": "实用",
        "price": 199,
        "currency": "CNY",
        "description": "礼物描述",
        "tags": ["实用"],
        "image_url": "https://example.test/gift.png",
        "buy_url": "https://example.test/buy",
    }
    gift_again = await client.post(
        "/api/me/favorites",
        json={"target_type": "gift", "target_id": str(gift.id)},
    )
    assert gift_again.status_code == 201
    assert gift_again.json()["id"] == gift_favorite.json()["id"]
    assert (
        await client.post(
            "/api/me/favorites",
            json={"target_type": "gift", "target_id": str(inactive.id)},
        )
    ).status_code == 404
    assert (
        await client.post(
            "/api/me/favorites",
            json={"target_type": "gift", "target_id": str(uuid4())},
        )
    ).status_code == 404

    gift_list = await client.get("/api/gifts")
    assert gift_list.status_code == 200
    gift_ids = {item["id"] for item in gift_list.json()["items"]}
    assert str(gift.id) in gift_ids
    assert str(inactive.id) not in gift_ids
    assert (await client.get(f"/api/gifts/{gift.id}")).status_code == 200
    assert (await client.get(f"/api/gifts/{inactive.id}")).status_code == 404

    gift_favorites = await client.get("/api/me/favorites", params={"target_type": "gift"})
    assert gift_favorites.json()["total"] == 1
    assert (
        await client.delete(f"/api/me/favorites/{gift_favorite.json()['id']}")
    ).status_code == 204
    assert (
        await client.delete(f"/api/me/favorites/{gift_favorite.json()['id']}")
    ).status_code == 404
    assert (await client.delete(f"/api/me/favorites/{favorite['id']}")).status_code == 204
    assert (await client.get("/api/me/favorites")).json()["total"] == 0
