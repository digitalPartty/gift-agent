import json
from collections.abc import AsyncIterator
from datetime import UTC, datetime
from typing import Any
from uuid import uuid4

import httpx
import pytest
from sqlalchemy import delete
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.db.models import LlmProvider, User
from app.db.session import engine, get_session
from app.integrations.llm import LLMError
from app.integrations.web_search import SearchResult
from app.main import app
from app.services import conversation as conversation_service
from app.services.llm_providers import LLMRuntime

pytestmark = pytest.mark.integration

ADMIN_HEADERS = {"X-Admin-Token": "test-admin-key"}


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


def parse_sse(body: str) -> list[tuple[str, dict[str, Any]]]:
    events: list[tuple[str, dict[str, Any]]] = []
    name = ""
    for line in body.splitlines():
        if line.startswith("event: "):
            name = line[7:]
        elif line.startswith("data: "):
            events.append((name, json.loads(line[6:])))
    return events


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
            # Tests expect a clean provider table. This delete is part of the
            # rolled-back transaction, so the developer's providers are restored.
            await session.execute(delete(LlmProvider))
            await session.commit()
            yield session
        finally:
            await session.close()
            await transaction.rollback()
    await engine.dispose()


@pytest.fixture
async def test_user(db_session: AsyncSession) -> User:
    user = User(
        email=f"api-flow-{uuid4().hex}@example.test",
        password_hash="!test",
        display_name="API Flow",
        email_verified_at=datetime.now(UTC),
    )
    db_session.add(user)
    await db_session.commit()
    return user


@pytest.fixture
async def client(
    db_session: AsyncSession,
    test_user: User,
    monkeypatch: pytest.MonkeyPatch,
) -> AsyncIterator[httpx.AsyncClient]:
    async def override_get_session() -> AsyncIterator[AsyncSession]:
        yield db_session

    async def override_get_current_user() -> User:
        return test_user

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


async def make_ready_conversation(client: httpx.AsyncClient) -> str:
    created = await client.post("/api/conversations", json={})
    assert created.status_code == 201
    conversation_id = str(created.json()["id"])

    first = await client.post(
        f"/api/conversations/{conversation_id}/messages",
        json={"content": "女朋友小周下周生日，预算 500 以内。她喜欢摄影，周末常带着微单出门。"},
    )
    first_done = parse_sse(first.text)[-1][1]
    assert first_done["brief"]["stage"] == "interview"
    assert first_done["brief"]["missing"] == ["送礼目的"]
    assert first_done["brief"]["recommendations"] == []

    second = await client.post(
        f"/api/conversations/{conversation_id}/messages",
        json={"content": "这次主要想维护好关系，表达一下心意。"},
    )
    second_events = parse_sse(second.text)
    second_done = second_events[-1][1]
    assert second_done["brief"]["stage"] == "ready"
    assert second_done["brief"]["missing"] == []
    assert second_done["brief"]["recommendations"] == []
    assert "推荐" not in [name for name, _ in second_events]
    return conversation_id


async def test_conversation_streams_ready_and_waits_for_explicit_generation(
    client: httpx.AsyncClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    conversation_id = await make_ready_conversation(client)

    detail = await client.get(f"/api/conversations/{conversation_id}")
    assert detail.json()["stage"] == "ready"
    assert detail.json()["brief"]["coach"] is None
    assert detail.json()["brief"]["recommendations"] == []

    # No model configured: chat and generation are both blocked with a readable message.
    async def no_llm(_session: object, _settings: object, _user: object) -> None:
        return None

    monkeypatch.setattr(conversation_service, "resolve_user_llm_runtime", no_llm)
    blocked = await client.post(
        f"/api/conversations/{conversation_id}/messages", json={"content": "需要"}
    )
    assert blocked.status_code == 409
    assert "个人中心" in blocked.json()["detail"]

    response = await client.post(f"/api/conversations/{conversation_id}/recommendations")
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/event-stream")
    events = parse_sse(response.text)
    assert events[0][0] == "stage"
    assert events[-1][0] == "error"
    assert "模型" in events[-1][1]["detail"] and "个人中心" in events[-1][1]["detail"]
    assert (await client.get(f"/api/conversations/{conversation_id}")).json()["stage"] == "ready"

    # With a model but no search runtime, generation is blocked as well.
    monkeypatch.setattr(conversation_service, "resolve_user_llm_runtime", fake_user_llm_runtime)

    async def no_search(_session: object, _settings: object, _user: object) -> None:
        return None

    monkeypatch.setattr(conversation_service, "resolve_user_search_runtime", no_search)
    search_blocked = await client.post(f"/api/conversations/{conversation_id}/recommendations")
    search_events = parse_sse(search_blocked.text)
    assert search_events[-1][0] == "error"
    assert "搜索" in search_events[-1][1]["detail"] and "个人中心" in search_events[-1][1]["detail"]
    assert (await client.get(f"/api/conversations/{conversation_id}")).json()["stage"] == "ready"

    # Replying "需要" to the ready prompt flags auto_generate so the UI calls the
    # generation endpoint itself instead of asking the user to click again.
    confirm = await client.post(
        f"/api/conversations/{conversation_id}/messages", json={"content": "需要"}
    )
    confirm_done = parse_sse(confirm.text)[-1][1]
    assert confirm_done["auto_generate"] is True
    assert confirm_done["brief"]["stage"] == "ready"

    assert (await client.get("/api/admin/stats")).status_code == 401
    assert (await client.get("/api/admin/stats", headers=ADMIN_HEADERS)).status_code == 200


async def test_explicit_generation_uses_web_search_and_coach(
    client: httpx.AsyncClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    from app.integrations.llm import LLMError
    from app.services import conversation as conversation_service
    from app.services.llm_providers import LLMRuntime

    conversation_id = await make_ready_conversation(client)
    search_results = [
        SearchResult("送领导礼物怎么选", "https://example.test/a", "预算 500 的实用礼物"),
        SearchResult("送领导礼物清单", "https://example.test/b", "茶叶、钢笔、保温杯"),
        SearchResult("给领导送礼的礼节", "https://example.test/c", "心意比价格重要"),
    ]
    seen_queries: list[str] = []

    async def fake_gather(queries: list[str], **_kwargs: object) -> list[SearchResult]:
        assert _kwargs.get("runtime") is fake_search
        seen_queries.extend(queries)
        return search_results

    async def fake_runtime(_session: object, _settings: object, _user: object) -> LLMRuntime:
        return LLMRuntime(
            source="database",
            provider_id="test-gateway",
            display_name="Test Gateway",
            base_url="https://gateway.example/v1",
            api_key="test-key",
            model="test-model",
            extract_model=None,
            timeout_seconds=30.0,
            temperature=0.2,
        )

    fake_search = object()

    async def fake_search_runtime(_session: object, _settings: object, _user: object) -> object:
        return fake_search

    class ScriptedCoach:
        async def complete_json(
            self, *, system: str, user: str, model: str | None = None
        ) -> dict[str, Any]:
            if "送礼与人情世故教练" not in system:
                raise LLMError("not used in this test")
            fields = json.loads(user.split("<fields>\n", 1)[1].split("\n</fields>", 1)[0])
            results = json.loads(
                user.split("<web_results>\n", 1)[1].split("\n</web_results>", 1)[0]
            )
            goal = next(field for field in fields if field["id"] == "goal")
            categories = ["实用", "纪念", "体验"]
            return {
                "reply": "已整理好一份送礼策略和 3 个礼物方向。",
                "coach": {
                    "relationship_read": "你希望借生日向领导表达心意。",
                    "what_you_gain": "对方可能会记住你，但不等于承诺任何回报。",
                    "how_to_give": "提前想好由头，当面简短地送，不要求对方回礼。",
                    "script": "一点小心意，谢谢您平时的照顾。",
                    "if_not_met": "没回馈也保持自然，别追问别施压。",
                    "boundaries": "不送超出人情常规的贵重物品，不向公职人员送礼。",
                },
                "recommendations": [
                    {
                        "name": f"礼物方向 {index}",
                        "category": categories[index],
                        "price": 0,
                        "match_score": 4.6 - index * 0.1,
                        "reason": f"{goal['quote']}。{result['snippet']}",
                        "caution": "量力而行，别让对方有压力。",
                        "evidence_source_id": goal["id"],
                        "source_url": result["url"],
                        "tags": ["体面", "实用"],
                    }
                    for index, result in enumerate(results[:3])
                ],
            }

    monkeypatch.setattr(conversation_service, "gather_search_results", fake_gather)
    monkeypatch.setattr(conversation_service, "resolve_user_llm_runtime", fake_runtime)
    monkeypatch.setattr(conversation_service, "resolve_user_search_runtime", fake_search_runtime)
    monkeypatch.setattr(
        conversation_service,
        "build_client_for_runtime",
        lambda _runtime: ScriptedCoach(),
    )

    response = await client.post(f"/api/conversations/{conversation_id}/recommendations")
    assert response.status_code == 200
    events = parse_sse(response.text)
    assert events[0][0] == "stage"
    assert events[0][1]["brief"]["stage"] == "generating"
    progress_steps = [payload["step"] for name, payload in events if name == "progress"]
    assert {"understand", "search", "compose", "verify"} <= set(progress_steps)
    assert [name for name, _ in events].count("recommendation") == 3
    assert events[-1][0] == "done"
    done = events[-1][1]
    assert done["brief"]["stage"] == "done"
    assert len(done["brief"]["recommendations"]) == 3
    assert all(rec["id"] for rec in done["brief"]["recommendations"])
    assert all(rec["favorite_id"] is None for rec in done["brief"]["recommendations"])
    assert done["brief"]["recommendations"][0]["source"]["url"] == "https://example.test/a"
    assert done["brief"]["recommendations"][0]["verification"]["source_verified"] is False
    assert done["brief"]["recommendations"][0]["verification"]["note"] == "参考方向，未核验价格"
    assert done["brief"]["coach"]["if_not_met"].startswith("没回馈")
    assert seen_queries and "礼物" in seen_queries[0]

    detail = await client.get(f"/api/conversations/{conversation_id}")
    assert detail.json()["stage"] == "done"
    assert detail.json()["brief"]["coach"]["relationship_read"] == "你希望借生日向领导表达心意。"
    assert len(detail.json()["brief"]["recommendations"]) == 3
    assert detail.json()["brief"]["recommendations"][0]["verification"]["source_verified"] is False

    # A new message after a report goes back to ready and clears the stale report.
    follow = await client.post(
        f"/api/conversations/{conversation_id}/messages",
        json={"content": "再便宜一点，最好 300 以内"},
    )
    follow_done = parse_sse(follow.text)[-1][1]
    assert follow_done["brief"]["stage"] == "ready"
    assert follow_done["brief"]["recommendations"] == []
    assert follow_done["brief"]["coach"] is None


async def test_admin_llm_provider_crud_and_status(
    client: httpx.AsyncClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    from app.schemas.llm import LlmModelOption
    from app.services import llm_providers as provider_service

    payload = {
        "provider_id": "pytest-gateway",
        "display_name": "Pytest Gateway",
        "base_url": "https://gateway.example/v1",
        "api_protocol": "openai-completions",
        "api_key": "sk-pytest-1234567890abcdef",
        "models": [{"id": "model-a", "display_name": "Model A"}],
        "default_model": "model-a",
    }
    created = await client.post("/api/admin/llm/providers", headers=ADMIN_HEADERS, json=payload)
    assert created.status_code == 201
    first: dict[str, Any] = created.json()
    assert first["is_active"] is True and first["api_key_set"] is True
    assert "api_key" not in first
    assert "sk-pytest-1234567890abcdef" not in created.text

    duplicate = await client.post("/api/admin/llm/providers", headers=ADMIN_HEADERS, json=payload)
    assert duplicate.status_code == 409

    second_payload = {**payload, "provider_id": "pytest-alt", "display_name": "Pytest Alt"}
    second = (
        await client.post("/api/admin/llm/providers", headers=ADMIN_HEADERS, json=second_payload)
    ).json()
    assert second["is_active"] is False
    assert (
        await client.post(
            f"/api/admin/llm/providers/{second['id']}/activate", headers=ADMIN_HEADERS
        )
    ).json()["is_active"] is True

    patched = await client.patch(
        f"/api/admin/llm/providers/{first['id']}",
        headers=ADMIN_HEADERS,
        json={
            "display_name": "Pytest Gateway 2",
            "models": [{"id": "model-b"}],
            "default_model": "model-b",
        },
    )
    assert patched.status_code == 200
    assert patched.json()["default_model"] == "model-b"
    assert (
        await client.patch(
            f"/api/admin/llm/providers/{first['id']}",
            headers=ADMIN_HEADERS,
            json={"default_model": "not-in-list"},
        )
    ).status_code == 422

    async def fake_probe(base_url: str, api_key: str) -> list[LlmModelOption]:
        assert api_key == "sk-pytest-1234567890abcdef"
        return [LlmModelOption(id="probe-model", display_name="Probe Model")]

    monkeypatch.setattr(provider_service, "probe_models", fake_probe)
    probed = await client.post(
        "/api/admin/llm/probe",
        headers=ADMIN_HEADERS,
        json={"base_url": "https://gateway.example/v1", "provider_id": first["id"]},
    )
    assert probed.status_code == 200
    assert probed.json()["items"] == [{"id": "probe-model", "display_name": "Probe Model"}]

    status_body = (await client.get("/api/admin/llm/status", headers=ADMIN_HEADERS)).json()
    assert status_body["enabled"] is True and status_body["source"] == "database"
    # Platform providers can stay active together; status resolves the latest updated one.
    providers = (await client.get("/api/admin/llm/providers", headers=ADMIN_HEADERS)).json()[
        "items"
    ]
    assert {item["provider_id"] for item in providers if item["is_active"]} == {
        "pytest-gateway",
        "pytest-alt",
    }
    assert status_body["provider_id"] == "pytest-gateway"

    for provider_key in (first["id"], second["id"]):
        assert (
            await client.delete(f"/api/admin/llm/providers/{provider_key}", headers=ADMIN_HEADERS)
        ).status_code == 204
