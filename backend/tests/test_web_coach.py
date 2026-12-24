import json
from typing import Any

import httpx
import pytest

from app.integrations.web_search import SearchResult, SearchRuntime, WebSearchError, search_web
from app.services.profile import ProfileData, ProfileFieldData
from app.services.prompts import WEB_COACH_SYSTEM
from app.services.web_coach import (
    build_search_queries,
    gather_search_results,
    generate_web_coach,
    validate_web_coach,
)


def make_results() -> list[SearchResult]:
    return [
        SearchResult("送礼怎么选", "https://example.test/a", "送领导实用礼物"),
        SearchResult("送礼礼节", "https://example.test/b", "礼轻情意重"),
        SearchResult("生日礼物清单", "https://example.test/c", "茶叶和钢笔"),
    ]


def make_fields() -> list[ProfileFieldData]:
    return [
        ProfileFieldData("goal", "目的", "职场铺路", "主要想职场铺路"),
        ProfileFieldData("relation", "关系", "上司", "上司"),
    ]


def valid_response() -> dict[str, object]:
    coach = {
        "relationship_read": "你在上司的领导下工作，想借生日表达心意。",
        "what_you_gain": "可能让上司记住你的用心，但不是回报承诺。",
        "how_to_give": "私下、简短、自然，别让对方为难。",
        "script": "一点心意，谢谢您平时的照顾。",
        "if_not_met": "没有回馈也别追问，保持正常工作关系。",
        "boundaries": "别送贵重物品，公职人员要守合规红线。",
    }
    recs = [
        {
            "name": f"礼物 {index}",
            "category": category,
            "price": 0,
            "match_score": 4.5 - index * 0.1,
            "reason": "主要想职场铺路。送礼礼节参考。",
            "caution": "量力而行。",
            "evidence_source_id": "goal",
            "source_url": result.url,
            "tags": ["体面"],
        }
        for index, (category, result) in enumerate(
            zip(["实用", "纪念", "体验"], make_results(), strict=True)
        )
    ]
    return {"reply": "已整理好。", "coach": coach, "recommendations": recs}


def test_build_search_queries_include_relationship_and_goal():
    profile = ProfileData(
        relation="superior", occasion="birthday", budget_max=500, gift_goal="职场铺路"
    )
    queries = build_search_queries(profile)
    assert queries
    assert "上司" in queries[0]
    assert "职场铺路" in " ".join(queries)


def test_web_coach_prompt_forbids_unstated_giver_identity():
    assert "不要推断用户本人的性别" in WEB_COACH_SYSTEM
    assert "不能写成“母女”" in WEB_COACH_SYSTEM


def test_build_search_queries_for_condolence_use_funeral_wording():
    queries = build_search_queries(
        ProfileData(relation="superior", occasion="condolence", budget_max=50)
    )
    assert "白事" in queries[0]
    assert "随礼" in queries[0]
    assert "礼物推荐" not in queries[0]


def test_build_search_queries_uses_free_form_occasion_text():
    queries = build_search_queries(
        ProfileData(relation="teacher", occasion_text="谢师宴", budget_max=500)
    )
    assert "谢师宴" in queries[0]


@pytest.mark.asyncio
async def test_generate_web_coach_retries_after_invalid_output():
    class FlakyClient:
        def __init__(self) -> None:
            self.calls = 0

        async def complete_json(
            self, *, system: str, user: str, model: str | None = None
        ) -> dict[str, Any]:
            self.calls += 1
            if self.calls == 1:
                return {"not": "a report"}
            return valid_response()

    client = FlakyClient()
    result = await generate_web_coach(
        client,
        profile=ProfileData(relation="superior", occasion="birthday", budget_max=500),
        fields=make_fields(),
        results=make_results(),
    )
    assert client.calls == 2
    assert result is not None
    assert len(result.drafts) == 3


def test_validate_web_coach_maps_sources_to_drafts():
    result = validate_web_coach(valid_response(), results=make_results(), fields=make_fields())
    assert result is not None
    assert len(result.drafts) == 3
    assert result.drafts[0].source_url == "https://example.test/a"
    assert result.drafts[0].source_title == "送礼怎么选"
    assert result.drafts[0].evidence["source_id"] == "goal"
    assert result.coach.if_not_met.startswith("没有回馈")


def test_validate_web_coach_rejects_unlisted_source():
    payload = valid_response()
    recs = payload["recommendations"]
    assert isinstance(recs, list)
    recs[0]["source_url"] = "https://invented.example/x"
    assert validate_web_coach(payload, results=make_results(), fields=make_fields()) is None


def test_validate_web_coach_rejects_price_below_budget_min():
    payload = valid_response()
    recs = payload["recommendations"]
    assert isinstance(recs, list)
    recs[0]["price"] = 268
    profile = ProfileData(relation="superior", occasion="birthday", budget_min=300, budget_max=500)
    assert (
        validate_web_coach(
            payload,
            results=make_results(),
            fields=make_fields(),
            profile=profile,
            user_texts=["主要想职场铺路"],
        )
        is None
    )


def test_validate_web_coach_rejects_price_above_budget_max():
    payload = valid_response()
    recs = payload["recommendations"]
    assert isinstance(recs, list)
    recs[0]["price"] = 600
    profile = ProfileData(relation="superior", occasion="birthday", budget_max=500)
    assert (
        validate_web_coach(payload, results=make_results(), fields=make_fields(), profile=profile)
        is None
    )


def test_validate_web_coach_allows_unknown_price_within_budget():
    profile = ProfileData(relation="superior", occasion="birthday", budget_max=500)
    assert (
        validate_web_coach(
            valid_response(),
            results=make_results(),
            fields=make_fields(),
            profile=profile,
            user_texts=["主要想职场铺路"],
        )
        is not None
    )


def test_validate_web_coach_rejects_taboo_conflict():
    payload = valid_response()
    recs = payload["recommendations"]
    assert isinstance(recs, list)
    recs[0]["name"] = "香水礼盒"
    profile = ProfileData(taboos=["香水"])
    assert (
        validate_web_coach(payload, results=make_results(), fields=make_fields(), profile=profile)
        is None
    )


def test_validate_web_coach_rejects_owned_item_but_keeps_its_accessory():
    payload = valid_response()
    recs = payload["recommendations"]
    assert isinstance(recs, list)
    profile = ProfileData(already_has=["微单相机"])
    recs[0]["name"] = "微单相机"
    assert (
        validate_web_coach(payload, results=make_results(), fields=make_fields(), profile=profile)
        is None
    )
    recs[0]["name"] = "适配微单的皮质相机背带"
    assert (
        validate_web_coach(payload, results=make_results(), fields=make_fields(), profile=profile)
        is not None
    )


def test_validate_web_coach_rejects_evidence_not_verbatim_from_user_messages():
    payload = valid_response()
    profile = ProfileData(relation="superior", occasion="birthday", budget_max=500)
    assert (
        validate_web_coach(
            payload,
            results=make_results(),
            fields=make_fields(),
            profile=profile,
            user_texts=["完全无关的一句话"],
        )
        is None
    )


@pytest.mark.asyncio
async def test_generate_web_coach_feeds_validation_error_back_on_retry():
    class BudgetClient:
        def __init__(self) -> None:
            self.users: list[str] = []

        async def complete_json(
            self, *, system: str, user: str, model: str | None = None
        ) -> dict[str, Any]:
            self.users.append(user)
            if len(self.users) == 1:
                payload = valid_response()
                recs = payload["recommendations"]
                assert isinstance(recs, list)
                recs[0]["price"] = 600
                return payload
            return valid_response()

    client = BudgetClient()
    result = await generate_web_coach(
        client,
        profile=ProfileData(relation="superior", occasion="birthday", budget_max=500),
        fields=make_fields(),
        results=make_results(),
        user_texts=["主要想职场铺路"],
    )
    assert result is not None
    assert len(client.users) == 2
    assert "高于预算上限 500 元" in client.users[1]


@pytest.mark.asyncio
async def test_search_web_parses_firecrawl_payload():
    captured: dict[str, object] = {}

    def handler(request: httpx.Request) -> httpx.Response:
        captured["url"] = str(request.url)
        captured["body"] = json.loads(request.content)
        return httpx.Response(
            200,
            json={
                "success": True,
                "data": {
                    "web": [
                        {"url": "https://example.test/a", "title": "A", "description": "aaa"},
                        {"url": "https://example.test/b", "title": "B", "description": "bbb"},
                    ]
                },
            },
        )

    runtime = SearchRuntime(provider="firecrawl", api_key="fc-test-key")
    results = await search_web(
        "送领导礼物", runtime, limit=2, transport=httpx.MockTransport(handler)
    )
    assert [result.url for result in results] == [
        "https://example.test/a",
        "https://example.test/b",
    ]
    assert captured["url"] == "https://api.firecrawl.dev/v2/search"
    body = captured["body"]
    assert isinstance(body, dict) and body["query"] == "送领导礼物"


@pytest.mark.asyncio
async def test_search_web_turns_http_error_into_search_error():
    def handler(_: httpx.Request) -> httpx.Response:
        return httpx.Response(429)

    runtime = SearchRuntime(provider="firecrawl", api_key="fc-test-key")
    with pytest.raises(WebSearchError):
        await search_web("x", runtime, transport=httpx.MockTransport(handler))


@pytest.mark.asyncio
async def test_search_web_does_not_fall_back_when_provider_fails():
    calls: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(str(request.url))
        return httpx.Response(429)

    runtime = SearchRuntime(provider="firecrawl", api_key="fc-test-key")
    with pytest.raises(WebSearchError):
        await search_web("生日礼物", runtime, limit=3, transport=httpx.MockTransport(handler))
    assert calls == ["https://api.firecrawl.dev/v2/search"]


@pytest.mark.asyncio
async def test_gather_search_results_passes_runtime_to_search_web(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from app.services import web_coach

    seen: list[tuple[str, SearchRuntime, int]] = []

    async def fake_search(
        query: str,
        runtime: SearchRuntime,
        *,
        limit: int = 6,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> list[SearchResult]:
        seen.append((query, runtime, limit))
        return [SearchResult("结果", "https://example.test/result", "摘要")]

    monkeypatch.setattr(web_coach, "search_web", fake_search)
    runtime = SearchRuntime(provider="tavily", api_key="tv-test-key", timeout_seconds=12)
    results = await gather_search_results(
        ["生日礼物"],
        runtime=runtime,
        per_query_limit=3,
        max_total=5,
    )
    assert [result.url for result in results] == ["https://example.test/result"]
    assert seen == [("生日礼物", runtime, 3)]
