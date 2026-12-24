"""Provider-specific web search adapters.

Each call uses exactly the configured provider. Failures are surfaced as
``WebSearchError``. The only fallback is the legacy keyless Firecrawl mode,
which falls back to Keenable when the public Firecrawl endpoint fails.
"""

from dataclasses import dataclass
from typing import Any
from urllib.parse import urlparse

import httpx

from app.integrations.http import create_http_client
from app.schemas.resources import SEARCH_PROVIDER_NAMES


class WebSearchError(Exception):
    pass


@dataclass(frozen=True)
class SearchResult:
    title: str
    url: str
    snippet: str


@dataclass(frozen=True)
class SearchRuntime:
    provider: str
    api_key: str
    base_url: str | None = None
    timeout_seconds: float = 45.0


def _clean_result(*, title: Any, url: Any, snippet: Any) -> SearchResult | None:
    if not isinstance(url, str) or not url.startswith(("http://", "https://")):
        return None
    if not isinstance(title, str) or not title.strip():
        return None
    text = snippet.strip() if isinstance(snippet, str) else ""
    return SearchResult(title=title.strip(), url=url, snippet=text)


def _collect(
    items: Any,
    *,
    title_key: str,
    url_key: str,
    snippet_keys: tuple[str, ...],
    limit: int,
) -> list[SearchResult]:
    if not isinstance(items, list):
        return []
    results: list[SearchResult] = []
    seen: set[str] = set()
    for item in items:
        if not isinstance(item, dict):
            continue
        snippet: Any = ""
        for key in snippet_keys:
            value = item.get(key)
            if isinstance(value, str) and value.strip():
                snippet = value
                break
        result = _clean_result(
            title=item.get(title_key),
            url=item.get(url_key),
            snippet=snippet,
        )
        if result is None or result.url in seen:
            continue
        seen.add(result.url)
        results.append(result)
        if len(results) >= limit:
            break
    return results


def _ensure_results(results: list[SearchResult]) -> list[SearchResult]:
    if not results:
        raise WebSearchError("联网搜索没有返回可用结果")
    return results


async def _request_json(
    runtime: SearchRuntime,
    method: str,
    url: str,
    *,
    headers: dict[str, str] | None = None,
    json_body: dict[str, Any] | None = None,
    params: dict[str, str] | None = None,
    transport: httpx.AsyncBaseTransport | None = None,
) -> Any:
    try:
        async with create_http_client(
            timeout=runtime.timeout_seconds, transport=transport
        ) as client:
            response = await client.request(
                method,
                url,
                headers=headers,
                json=json_body,
                params=params,
            )
    except (httpx.HTTPError, httpx.InvalidURL) as exc:
        raise WebSearchError(f"联网搜索失败：{type(exc).__name__}") from exc
    if response.status_code >= 400:
        raise WebSearchError(f"联网搜索失败：HTTP {response.status_code}")
    try:
        return response.json()
    except ValueError as exc:
        raise WebSearchError("联网搜索返回了无法解析的内容") from exc


async def _search_firecrawl(
    query: str,
    runtime: SearchRuntime,
    limit: int,
    transport: httpx.AsyncBaseTransport | None,
) -> list[SearchResult]:
    headers: dict[str, str] = {}
    if runtime.api_key.strip():
        headers["Authorization"] = f"Bearer {runtime.api_key}"
    payload = await _request_json(
        runtime,
        "POST",
        "https://api.firecrawl.dev/v2/search",
        headers=headers,
        json_body={
            "query": query,
            "limit": limit,
            "sources": ["web"],
            "timeout": 30000,
        },
        transport=transport,
    )
    data = payload.get("data") if isinstance(payload, dict) else None
    web = data.get("web") if isinstance(data, dict) else None
    return _ensure_results(
        _collect(
            web,
            title_key="title",
            url_key="url",
            snippet_keys=("description", "snippet"),
            limit=limit,
        )
    )


async def _search_keenable(
    query: str,
    runtime: SearchRuntime,
    limit: int,
    transport: httpx.AsyncBaseTransport | None,
) -> list[SearchResult]:
    """The keyless fallback the original web search used after Firecrawl failed."""
    payload = await _request_json(
        runtime,
        "POST",
        "https://api.keenable.ai/v1/search/public",
        headers={"x-keenable-title": "gift-agent"},
        json_body={"query": query, "max_results": limit},
        transport=transport,
    )
    raw = payload.get("results") if isinstance(payload, dict) else None
    return _ensure_results(
        _collect(
            raw,
            title_key="title",
            url_key="url",
            snippet_keys=("snippet", "description"),
            limit=limit,
        )
    )


async def _search_tavily(
    query: str,
    runtime: SearchRuntime,
    limit: int,
    transport: httpx.AsyncBaseTransport | None,
) -> list[SearchResult]:
    payload = await _request_json(
        runtime,
        "POST",
        "https://api.tavily.com/search",
        json_body={
            "api_key": runtime.api_key,
            "query": query,
            "max_results": limit,
        },
        transport=transport,
    )
    raw = payload.get("results") if isinstance(payload, dict) else None
    return _ensure_results(
        _collect(
            raw,
            title_key="title",
            url_key="url",
            snippet_keys=("content", "snippet"),
            limit=limit,
        )
    )


async def _search_exa(
    query: str,
    runtime: SearchRuntime,
    limit: int,
    transport: httpx.AsyncBaseTransport | None,
) -> list[SearchResult]:
    payload = await _request_json(
        runtime,
        "POST",
        "https://api.exa.ai/search",
        headers={"x-api-key": runtime.api_key},
        json_body={"query": query, "numResults": limit},
        transport=transport,
    )
    raw = payload.get("results") if isinstance(payload, dict) else None
    return _ensure_results(
        _collect(
            raw,
            title_key="title",
            url_key="url",
            snippet_keys=("text", "snippet", "summary"),
            limit=limit,
        )
    )


async def _search_serper(
    query: str,
    runtime: SearchRuntime,
    limit: int,
    transport: httpx.AsyncBaseTransport | None,
) -> list[SearchResult]:
    payload = await _request_json(
        runtime,
        "POST",
        "https://google.serper.dev/search",
        headers={"X-API-KEY": runtime.api_key},
        json_body={"q": query, "num": limit},
        transport=transport,
    )
    raw = payload.get("organic") if isinstance(payload, dict) else None
    return _ensure_results(
        _collect(
            raw,
            title_key="title",
            url_key="link",
            snippet_keys=("snippet",),
            limit=limit,
        )
    )


async def _search_bocha(
    query: str,
    runtime: SearchRuntime,
    limit: int,
    transport: httpx.AsyncBaseTransport | None,
) -> list[SearchResult]:
    payload = await _request_json(
        runtime,
        "POST",
        "https://api.bochaai.com/v1/web-search",
        headers={"Authorization": f"Bearer {runtime.api_key}"},
        json_body={
            "query": query,
            "count": limit,
            "summary": True,
        },
        transport=transport,
    )
    data = payload.get("data") if isinstance(payload, dict) else None
    web_pages = data.get("webPages") if isinstance(data, dict) else None
    raw = web_pages.get("value") if isinstance(web_pages, dict) else None
    return _ensure_results(
        _collect(
            raw,
            title_key="name",
            url_key="url",
            snippet_keys=("snippet", "summary"),
            limit=limit,
        )
    )


async def _search_searxng(
    query: str,
    runtime: SearchRuntime,
    limit: int,
    transport: httpx.AsyncBaseTransport | None,
) -> list[SearchResult]:
    base_url = (runtime.base_url or "").rstrip("/")
    payload = await _request_json(
        runtime,
        "GET",
        f"{base_url}/search",
        params={"q": query, "format": "json"},
        transport=transport,
    )
    raw = payload.get("results") if isinstance(payload, dict) else None
    return _ensure_results(
        _collect(
            raw,
            title_key="title",
            url_key="url",
            snippet_keys=("content", "snippet"),
            limit=limit,
        )
    )


async def search_web(
    query: str,
    runtime: SearchRuntime,
    *,
    limit: int = 6,
    transport: httpx.AsyncBaseTransport | None = None,
) -> list[SearchResult]:
    if runtime is None:
        raise WebSearchError("搜索服务未配置")
    provider = (runtime.provider or "").strip().lower()
    if provider not in SEARCH_PROVIDER_NAMES:
        raise WebSearchError(f"不支持的搜索服务：{runtime.provider}")
    if provider == "searxng":
        base_url = (runtime.base_url or "").strip()
        parsed = urlparse(base_url)
        if not base_url or parsed.scheme not in {"http", "https"} or not parsed.netloc:
            raise WebSearchError("SearXNG 必须配置 Base URL")
    elif provider != "firecrawl" and not runtime.api_key.strip():
        raise WebSearchError("搜索服务缺少 API Key")

    if provider == "firecrawl":
        try:
            return await _search_firecrawl(query, runtime, limit, transport)
        except WebSearchError:
            # The original keyless search combined Firecrawl's public endpoint
            # with a Keenable public fallback. A keyed Firecrawl runtime keeps
            # the per-user "no automatic fallback" rule.
            if runtime.api_key.strip():
                raise
            return await _search_keenable(query, runtime, limit, transport)
    if provider == "tavily":
        return await _search_tavily(query, runtime, limit, transport)
    if provider == "exa":
        return await _search_exa(query, runtime, limit, transport)
    if provider == "serper":
        return await _search_serper(query, runtime, limit, transport)
    if provider == "bocha":
        return await _search_bocha(query, runtime, limit, transport)
    return await _search_searxng(query, runtime, limit, transport)
