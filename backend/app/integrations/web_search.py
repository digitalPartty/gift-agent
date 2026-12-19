"""Keyless web search: Firecrawl's public endpoint, with Keenable as a fallback."""

import logging
from dataclasses import dataclass
from typing import Any

import httpx

from app.core.config import get_settings
from app.integrations.http import create_http_client

logger = logging.getLogger(__name__)


class WebSearchError(Exception):
    pass


@dataclass(frozen=True)
class SearchResult:
    title: str
    url: str
    snippet: str


def _parse_firecrawl(payload: Any, limit: int) -> list[SearchResult]:
    if not isinstance(payload, dict):
        return []
    data = payload.get("data")
    raw = data.get("web") if isinstance(data, dict) else None
    if not isinstance(raw, list):
        return []
    results: list[SearchResult] = []
    seen: set[str] = set()
    for item in raw:
        if not isinstance(item, dict):
            continue
        url = item.get("url")
        title = item.get("title")
        snippet = item.get("description")
        if (
            isinstance(url, str)
            and url.startswith("http")
            and isinstance(title, str)
            and title.strip()
            and url not in seen
        ):
            seen.add(url)
            results.append(
                SearchResult(
                    title=title.strip(),
                    url=url,
                    snippet=snippet.strip() if isinstance(snippet, str) else "",
                )
            )
        if len(results) >= limit:
            break
    return results


async def _firecrawl_search(
    query: str,
    *,
    limit: int = 6,
    transport: httpx.AsyncBaseTransport | None = None,
) -> list[SearchResult]:
    settings = get_settings()
    headers = {"Content-Type": "application/json"}
    if settings.firecrawl_api_key.strip():
        headers["Authorization"] = f"Bearer {settings.firecrawl_api_key.strip()}"
    payload = {
        "query": query,
        "limit": limit,
        "sources": ["web"],
        "timeout": 30000,
    }
    try:
        async with create_http_client(
            timeout=settings.web_search_timeout_seconds, transport=transport
        ) as client:
            response = await client.post(
                "https://api.firecrawl.dev/v2/search", headers=headers, json=payload
            )
    except (httpx.HTTPError, httpx.InvalidURL) as exc:
        raise WebSearchError(f"联网搜索失败：{type(exc).__name__}") from exc
    if response.status_code >= 400:
        raise WebSearchError(f"联网搜索失败：HTTP {response.status_code}")
    try:
        results = _parse_firecrawl(response.json(), limit)
    except ValueError as exc:
        raise WebSearchError("联网搜索返回了无法解析的内容") from exc
    if not results:
        raise WebSearchError("联网搜索没有返回可用结果")
    return results


def _parse_keenable(payload: Any, limit: int) -> list[SearchResult]:
    if not isinstance(payload, dict):
        return []
    raw = payload.get("results")
    if not isinstance(raw, list):
        return []
    results: list[SearchResult] = []
    seen: set[str] = set()
    for item in raw:
        if not isinstance(item, dict):
            continue
        url = item.get("url")
        title = item.get("title")
        snippet = item.get("snippet") or item.get("description") or ""
        if (
            isinstance(url, str)
            and url.startswith("http")
            and isinstance(title, str)
            and title.strip()
            and url not in seen
        ):
            seen.add(url)
            results.append(
                SearchResult(
                    title=title.strip(),
                    url=url,
                    snippet=snippet.strip() if isinstance(snippet, str) else "",
                )
            )
        if len(results) >= limit:
            break
    return results


async def _keenable_search(
    query: str,
    *,
    limit: int = 6,
    transport: httpx.AsyncBaseTransport | None = None,
) -> list[SearchResult]:
    settings = get_settings()
    try:
        async with create_http_client(
            timeout=settings.web_search_timeout_seconds, transport=transport
        ) as client:
            response = await client.post(
                "https://api.keenable.ai/v1/search/public",
                headers={"Content-Type": "application/json", "x-keenable-title": "gift-agent"},
                json={"query": query, "max_results": limit},
            )
    except (httpx.HTTPError, httpx.InvalidURL) as exc:
        raise WebSearchError(f"联网搜索失败：{type(exc).__name__}") from exc
    if response.status_code >= 400:
        raise WebSearchError(f"联网搜索失败：HTTP {response.status_code}")
    try:
        results = _parse_keenable(response.json(), limit)
    except ValueError as exc:
        raise WebSearchError("联网搜索返回了无法解析的内容") from exc
    if not results:
        raise WebSearchError("联网搜索没有返回可用结果")
    return results


async def search_web(
    query: str,
    *,
    limit: int = 6,
    transport: httpx.AsyncBaseTransport | None = None,
) -> list[SearchResult]:
    try:
        return await _firecrawl_search(query, limit=limit, transport=transport)
    except WebSearchError as exc:
        logger.warning("firecrawl search failed: %s; trying keenable", exc)
        try:
            return await _keenable_search(query, limit=limit, transport=transport)
        except WebSearchError:
            raise exc from None
