import json
from typing import Any

import httpx
import pytest

from app.integrations.web_search import SearchResult, SearchRuntime, WebSearchError, search_web

ALL_PROVIDERS = ("firecrawl", "tavily", "exa", "serper", "bocha", "searxng")


def make_runtime(provider: str, **overrides: Any) -> SearchRuntime:
    values: dict[str, Any] = {
        "provider": provider,
        "api_key": "test-key",
        "timeout_seconds": 7.5,
    }
    if provider == "searxng":
        values["base_url"] = "https://searx.example"
    values.update(overrides)
    return SearchRuntime(**values)


def json_body(request: httpx.Request) -> dict[str, Any]:
    return json.loads(request.content.decode("utf-8"))


@pytest.mark.asyncio
async def test_firecrawl_adapter_posts_and_parses_data_web() -> None:
    captured: dict[str, Any] = {}

    def handler(request: httpx.Request) -> httpx.Response:
        captured["method"] = request.method
        captured["url"] = str(request.url)
        captured["auth"] = request.headers.get("authorization")
        captured["body"] = json_body(request)
        return httpx.Response(
            200,
            json={
                "success": True,
                "data": {
                    "web": [
                        {
                            "url": "https://example.test/a",
                            "title": "A",
                            "description": "aaa",
                        },
                        {
                            "url": "https://example.test/b",
                            "title": "B",
                            "description": "bbb",
                        },
                        {
                            "url": "https://example.test/c",
                            "title": "C",
                            "description": "ccc",
                        },
                    ]
                },
            },
        )

    results = await search_web(
        "送领导礼物",
        make_runtime("firecrawl", api_key="fc-key"),
        limit=2,
        transport=httpx.MockTransport(handler),
    )
    assert captured["method"] == "POST"
    assert captured["url"] == "https://api.firecrawl.dev/v2/search"
    assert captured["auth"] == "Bearer fc-key"
    assert captured["body"]["query"] == "送领导礼物"
    assert captured["body"]["limit"] == 2
    assert results == [
        SearchResult("A", "https://example.test/a", "aaa"),
        SearchResult("B", "https://example.test/b", "bbb"),
    ]


@pytest.mark.asyncio
async def test_tavily_adapter_posts_api_key_and_parses_results() -> None:
    captured: dict[str, Any] = {}

    def handler(request: httpx.Request) -> httpx.Response:
        captured["url"] = str(request.url)
        captured["body"] = json_body(request)
        return httpx.Response(
            200,
            json={
                "results": [
                    {
                        "title": "Tavily 结果",
                        "url": "https://example.test/tavily",
                        "content": "来自 Tavily 的摘要",
                    }
                ]
            },
        )

    results = await search_web(
        "生日礼物",
        make_runtime("tavily", api_key="tv-key"),
        limit=3,
        transport=httpx.MockTransport(handler),
    )
    assert captured["url"] == "https://api.tavily.com/search"
    assert captured["body"] == {
        "api_key": "tv-key",
        "query": "生日礼物",
        "max_results": 3,
    }
    assert results == [
        SearchResult("Tavily 结果", "https://example.test/tavily", "来自 Tavily 的摘要")
    ]


@pytest.mark.asyncio
async def test_exa_adapter_sends_api_key_header_and_parses_results() -> None:
    captured: dict[str, Any] = {}

    def handler(request: httpx.Request) -> httpx.Response:
        captured["url"] = str(request.url)
        captured["api_key"] = request.headers.get("x-api-key")
        captured["body"] = json_body(request)
        return httpx.Response(
            200,
            json={
                "results": [
                    {
                        "title": "Exa 文本",
                        "url": "https://example.test/exa-text",
                        "text": "Exa text",
                    },
                    {
                        "title": "Exa 摘要",
                        "url": "https://example.test/exa-snippet",
                        "snippet": "Exa snippet",
                    },
                ]
            },
        )

    results = await search_web(
        "茶叶礼盒",
        make_runtime("exa", api_key="exa-key"),
        limit=5,
        transport=httpx.MockTransport(handler),
    )
    assert captured["url"] == "https://api.exa.ai/search"
    assert captured["api_key"] == "exa-key"
    assert captured["body"] == {"query": "茶叶礼盒", "numResults": 5}
    assert results == [
        SearchResult("Exa 文本", "https://example.test/exa-text", "Exa text"),
        SearchResult("Exa 摘要", "https://example.test/exa-snippet", "Exa snippet"),
    ]


@pytest.mark.asyncio
async def test_serper_adapter_sends_api_key_header_and_parses_organic() -> None:
    captured: dict[str, Any] = {}

    def handler(request: httpx.Request) -> httpx.Response:
        captured["url"] = str(request.url)
        captured["api_key"] = request.headers.get("x-api-key")
        captured["body"] = json_body(request)
        return httpx.Response(
            200,
            json={
                "organic": [
                    {
                        "title": "Serper 结果",
                        "link": "https://example.test/serper",
                        "snippet": "来自 Serper 的摘要",
                    }
                ]
            },
        )

    results = await search_web(
        "保温杯",
        make_runtime("serper", api_key="serper-key"),
        limit=4,
        transport=httpx.MockTransport(handler),
    )
    assert captured["url"] == "https://google.serper.dev/search"
    assert captured["api_key"] == "serper-key"
    assert captured["body"] == {"q": "保温杯", "num": 4}
    assert results == [
        SearchResult("Serper 结果", "https://example.test/serper", "来自 Serper 的摘要")
    ]


@pytest.mark.asyncio
async def test_bocha_adapter_parses_data_web_pages_value() -> None:
    captured: dict[str, Any] = {}

    def handler(request: httpx.Request) -> httpx.Response:
        captured["url"] = str(request.url)
        captured["auth"] = request.headers.get("authorization")
        captured["body"] = json_body(request)
        return httpx.Response(
            200,
            json={
                "data": {
                    "webPages": {
                        "value": [
                            {
                                "name": "博查结果",
                                "url": "https://example.test/bocha",
                                "snippet": "来自博查的摘要",
                            }
                        ]
                    }
                }
            },
        )

    results = await search_web(
        "钢笔礼物",
        make_runtime("bocha", api_key="bocha-key"),
        limit=2,
        transport=httpx.MockTransport(handler),
    )
    assert captured["url"] == "https://api.bochaai.com/v1/web-search"
    assert captured["auth"] == "Bearer bocha-key"
    assert captured["body"] == {"query": "钢笔礼物", "count": 2, "summary": True}
    assert results == [SearchResult("博查结果", "https://example.test/bocha", "来自博查的摘要")]


@pytest.mark.asyncio
async def test_searxng_adapter_gets_json_results_from_configured_base_url() -> None:
    captured: dict[str, Any] = {}

    def handler(request: httpx.Request) -> httpx.Response:
        captured["method"] = request.method
        captured["url"] = str(request.url)
        captured["params"] = dict(request.url.params)
        return httpx.Response(
            200,
            json={
                "results": [
                    {
                        "title": "SearXNG 结果",
                        "url": "https://example.test/searxng",
                        "content": "来自 SearXNG 的摘要",
                    }
                ]
            },
        )

    results = await search_web(
        "手写贺卡",
        make_runtime("searxng", api_key="", base_url="https://searx.example/"),
        limit=6,
        transport=httpx.MockTransport(handler),
    )
    assert captured["method"] == "GET"
    assert captured["url"].startswith("https://searx.example/search?")
    assert captured["params"] == {"q": "手写贺卡", "format": "json"}
    assert results == [
        SearchResult("SearXNG 结果", "https://example.test/searxng", "来自 SearXNG 的摘要")
    ]


@pytest.mark.asyncio
@pytest.mark.parametrize("provider", ALL_PROVIDERS)
async def test_provider_http_error_becomes_web_search_error(provider: str) -> None:
    calls: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(str(request.url))
        return httpx.Response(429)

    with pytest.raises(WebSearchError):
        await search_web(
            "x",
            make_runtime(provider),
            transport=httpx.MockTransport(handler),
        )
    assert len(calls) == 1


@pytest.mark.asyncio
@pytest.mark.parametrize("provider", ALL_PROVIDERS)
async def test_provider_invalid_json_becomes_web_search_error(provider: str) -> None:
    def handler(_: httpx.Request) -> httpx.Response:
        return httpx.Response(200, text="not-json")

    with pytest.raises(WebSearchError):
        await search_web(
            "x",
            make_runtime(provider),
            transport=httpx.MockTransport(handler),
        )


@pytest.mark.asyncio
@pytest.mark.parametrize("provider", ALL_PROVIDERS)
async def test_provider_empty_results_become_web_search_error(provider: str) -> None:
    def handler(_: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={})

    with pytest.raises(WebSearchError):
        await search_web(
            "x",
            make_runtime(provider),
            transport=httpx.MockTransport(handler),
        )


@pytest.mark.asyncio
async def test_unknown_provider_is_rejected_without_any_request() -> None:
    calls: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(str(request.url))
        return httpx.Response(200, json={})

    with pytest.raises(WebSearchError):
        await search_web(
            "x",
            SearchRuntime(provider="keenable", api_key="test-key"),
            transport=httpx.MockTransport(handler),
        )
    assert calls == []


@pytest.mark.asyncio
async def test_missing_provider_credentials_are_rejected_before_request() -> None:
    calls: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(str(request.url))
        return httpx.Response(200, json={})

    transport = httpx.MockTransport(handler)
    with pytest.raises(WebSearchError):
        await search_web(
            "x",
            SearchRuntime(provider="tavily", api_key=""),
            transport=transport,
        )
    with pytest.raises(WebSearchError):
        await search_web(
            "x",
            SearchRuntime(provider="searxng", api_key="", base_url=None),
            transport=transport,
        )
    assert calls == []


@pytest.mark.asyncio
async def test_failed_provider_never_falls_back_to_another_provider() -> None:
    calls: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(str(request.url))
        return httpx.Response(500)

    with pytest.raises(WebSearchError):
        await search_web(
            "x",
            make_runtime("tavily"),
            transport=httpx.MockTransport(handler),
        )
    assert calls == ["https://api.tavily.com/search"]


@pytest.mark.asyncio
async def test_keyless_firecrawl_uses_public_endpoint_and_keenable_fallback() -> None:
    calls: list[tuple[str, str | None]] = []

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append((str(request.url), request.headers.get("authorization")))
        if "firecrawl" in str(request.url):
            return httpx.Response(429)
        return httpx.Response(
            200,
            json={
                "results": [
                    {
                        "title": "原版搜索结果",
                        "url": "https://example.test/legacy",
                        "snippet": "来自 Keenable 的摘要",
                    }
                ]
            },
        )

    results = await search_web(
        "生日礼物",
        make_runtime("firecrawl", api_key=""),
        limit=3,
        transport=httpx.MockTransport(handler),
    )
    assert calls == [
        ("https://api.firecrawl.dev/v2/search", None),
        ("https://api.keenable.ai/v1/search/public", None),
    ]
    assert results == [
        SearchResult("原版搜索结果", "https://example.test/legacy", "来自 Keenable 的摘要")
    ]


@pytest.mark.asyncio
async def test_keyless_firecrawl_succeeds_without_authorization_header() -> None:
    captured: dict[str, Any] = {}

    def handler(request: httpx.Request) -> httpx.Response:
        captured["url"] = str(request.url)
        captured["authorization"] = request.headers.get("authorization")
        return httpx.Response(
            200,
            json={
                "data": {
                    "web": [
                        {
                            "title": "免密结果",
                            "url": "https://example.test/keyless",
                            "description": "免密摘要",
                        }
                    ]
                }
            },
        )

    results = await search_web(
        "生日礼物",
        make_runtime("firecrawl", api_key=""),
        transport=httpx.MockTransport(handler),
    )
    assert captured == {"url": "https://api.firecrawl.dev/v2/search", "authorization": None}
    assert results[0].url == "https://example.test/keyless"


def test_keyless_firecrawl_is_a_valid_search_resource() -> None:
    from app.schemas.resources import SearchProviderCreate, UserSearchConfigCreate
    from app.services.resources import _search_config_error

    assert SearchProviderCreate(provider="firecrawl", display_name="原版搜索").api_key == ""
    assert UserSearchConfigCreate(provider="firecrawl", display_name="原版搜索").api_key == ""
    assert _search_config_error("firecrawl", "", None) is None
