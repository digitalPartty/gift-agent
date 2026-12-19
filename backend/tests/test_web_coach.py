import json
from typing import Any

import httpx
import pytest

from app.integrations.web_search import SearchResult, WebSearchError, search_web
from app.services.profile import ProfileData, ProfileFieldData
from app.services.web_coach import build_search_queries, generate_web_coach, validate_web_coach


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

    results = await search_web("送领导礼物", limit=2, transport=httpx.MockTransport(handler))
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

    with pytest.raises(WebSearchError):
        await search_web("x", transport=httpx.MockTransport(handler))


@pytest.mark.asyncio
async def test_search_web_falls_back_to_keenable_when_firecrawl_fails():
    def handler(request: httpx.Request) -> httpx.Response:
        if "firecrawl" in str(request.url):
            return httpx.Response(429)
        return httpx.Response(
            200,
            json={
                "results": [
                    {
                        "title": "生日礼物推荐",
                        "url": "https://example.test/x",
                        "snippet": "实用的生日礼物清单",
                    }
                ]
            },
        )

    results = await search_web("生日礼物", limit=3, transport=httpx.MockTransport(handler))
    assert [result.url for result in results] == ["https://example.test/x"]
    assert results[0].title == "生日礼物推荐"
