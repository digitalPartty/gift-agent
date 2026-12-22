"""Best-effort verification of a recommendation against the page it cites."""

import asyncio
import ipaddress
import re
import socket
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, replace
from html.parser import HTMLParser
from typing import Any
from urllib.parse import urljoin, urlparse

from app.integrations.http import create_http_client
from app.services.recommendation_draft import RecommendationDraft

FETCH_TIMEOUT_SECONDS = 8.0
MAX_PAGE_BYTES = 600_000
MAX_REDIRECTS = 3

GENERIC_NAME_WORDS = (
    "生日礼物",
    "成人礼",
    "礼物",
    "礼品",
    "推荐",
    "生日",
    "礼盒",
    "套装",
    "实用",
    "高级",
    "纪念",
    "女生",
    "男生",
    "送",
    "款",
    "主题",
    "创意",
    "小众",
)

STOCK_MARKERS = ("加入购物车", "立即购买", "有货", "现货", "库存")
OUT_OF_STOCK_MARKERS = ("缺货", "已售罄", "售罄", "下架", "暂时无货")


class _TextParser(HTMLParser):
    _SKIP = ("script", "style", "noscript", "svg")

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self._skip_depth = 0
        self._parts: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag in self._SKIP:
            self._skip_depth += 1

    def handle_endtag(self, tag: str) -> None:
        if tag in self._SKIP and self._skip_depth:
            self._skip_depth -= 1

    def handle_data(self, data: str) -> None:
        if not self._skip_depth:
            self._parts.append(data)

    def text(self) -> str:
        return " ".join(" ".join(self._parts).split())


def _is_public_url(url: str) -> bool:
    parsed = urlparse(url)
    if parsed.scheme not in {"http", "https"} or not parsed.hostname:
        return False
    try:
        infos = socket.getaddrinfo(parsed.hostname, parsed.port or 443, type=socket.SOCK_STREAM)
    except OSError:
        return False
    for info in infos:
        try:
            address = ipaddress.ip_address(info[4][0])
        except ValueError:
            return False
        if not address.is_global:
            return False
    return True


async def fetch_page_text(
    url: str, *, timeout_seconds: float = FETCH_TIMEOUT_SECONDS
) -> str | None:
    """Fetch a public http(s) page and return its visible text; None on any failure."""
    try:
        async with create_http_client(timeout=timeout_seconds) as client:
            for _ in range(MAX_REDIRECTS + 1):
                if not await asyncio.to_thread(_is_public_url, url):
                    return None
                async with client.stream(
                    "GET",
                    url,
                    headers={
                        "User-Agent": "Mozilla/5.0 (compatible; GiftAgent/0.2)",
                        "Accept": "text/html,application/xhtml+xml",
                    },
                    follow_redirects=False,
                ) as response:
                    if response.status_code in {301, 302, 303, 307, 308}:
                        location = response.headers.get("location")
                        if not location:
                            return None
                        url = urljoin(url, location)
                        continue
                    if response.status_code >= 400:
                        return None
                    chunks: list[bytes] = []
                    size = 0
                    async for chunk in response.aiter_bytes():
                        chunks.append(chunk)
                        size += len(chunk)
                        if size >= MAX_PAGE_BYTES:
                            break
                    raw = b"".join(chunks)[:MAX_PAGE_BYTES]
                    encoding = response.encoding or "utf-8"
                    try:
                        html = raw.decode(encoding, errors="replace")
                    except LookupError:
                        html = raw.decode("utf-8", errors="replace")
                    parser = _TextParser()
                    parser.feed(html)
                    return parser.text()[:200_000]
    except Exception:
        return None
    return None


def _name_keywords(name: str) -> list[str]:
    text = re.sub(r"[（(][^）)]*[）)]", " ", name)
    keywords: list[str] = []
    for part in re.findall(r"[0-9A-Za-z\u4e00-\u9fff]+", text):
        cleaned = part
        changed = True
        while changed:
            changed = False
            for word in GENERIC_NAME_WORDS:
                if cleaned.startswith(word) and len(cleaned) > len(word):
                    cleaned = cleaned[len(word) :]
                    changed = True
                if cleaned.endswith(word) and len(cleaned) > len(word):
                    cleaned = cleaned[: -len(word)]
                    changed = True
        if len(cleaned) >= 2 and cleaned not in keywords:
            keywords.append(cleaned)
    return keywords


def name_matches(name: str, text: str) -> bool:
    normalized = re.sub(r"\s+", "", text).lower()
    for keyword in _name_keywords(name):
        token = keyword.lower()
        if token in normalized:
            return True
        if len(token) >= 5 and any(token[i : i + 4] in normalized for i in range(len(token) - 3)):
            return True
    return False


def price_matches(price: int, text: str) -> bool:
    if price <= 0:
        return False
    pattern = rf"(?:[¥￥]\s*{price}(?:\.\d{{1,2}})?|(?<!\d){price}(?:\.\d{{1,2}})?\s*元)"
    return re.search(pattern, text) is not None


def stock_hint(text: str) -> bool | None:
    if any(marker in text for marker in OUT_OF_STOCK_MARKERS):
        return False
    if any(marker in text for marker in STOCK_MARKERS):
        return True
    return None


@dataclass(frozen=True)
class SourceCheck:
    source_verified: bool
    price_verified: bool
    in_stock: bool | None
    note: str

    def to_dict(self) -> dict[str, Any]:
        return {
            "source_verified": self.source_verified,
            "price_verified": self.price_verified,
            "in_stock": self.in_stock,
            "note": self.note,
        }


async def check_source(
    *,
    name: str,
    price: int,
    url: str,
    fetcher: Callable[[str], Awaitable[str | None]] | None = None,
) -> SourceCheck:
    text = await (fetcher or fetch_page_text)(url)
    if not text or not name_matches(name, text):
        return SourceCheck(False, False, None, "参考方向，未核验价格")
    verified_price = price_matches(price, text)
    stock = stock_hint(text)
    if price <= 0:
        note = "来源已核验 · 价格未标"
    elif verified_price:
        note = "来源已核验 · 价格一致"
    else:
        note = "来源已核验 · 价格未核验"
    if stock is True:
        note += " · 页面显示有货"
    elif stock is False:
        note += " · 页面提示缺货或下架"
    return SourceCheck(True, verified_price, stock, note)


async def verify_drafts(
    drafts: list[RecommendationDraft],
    *,
    fetcher: Callable[[str], Awaitable[str | None]] | None = None,
) -> list[RecommendationDraft]:
    checks = await asyncio.gather(
        *(
            check_source(
                name=draft.name,
                price=draft.price,
                url=draft.source_url or "",
                fetcher=fetcher,
            )
            for draft in drafts
        )
    )
    return [
        replace(draft, evidence={**draft.evidence, "verification": check.to_dict()})
        for draft, check in zip(drafts, checks, strict=True)
    ]
