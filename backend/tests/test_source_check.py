from uuid import uuid4

import pytest

from app.services.recommendation_draft import RecommendationDraft
from app.services.source_check import (
    _is_public_url,
    check_source,
    price_matches,
    verify_drafts,
)


@pytest.mark.asyncio
async def test_check_source_verifies_name_price_and_stock():
    async def fetcher(_: str) -> str:
        return "成人礼蓝牙耳机 售价 ¥268.00 加入购物车"

    check = await check_source(
        name="成人礼蓝牙耳机", price=268, url="https://example.test/x", fetcher=fetcher
    )
    assert check.source_verified is True
    assert check.price_verified is True
    assert check.in_stock is True
    assert check.note == "来源已核验 · 价格一致 · 页面显示有货"


@pytest.mark.asyncio
async def test_check_source_marks_unreachable_page_as_unverified():
    async def fetcher(_: str) -> None:
        return None

    check = await check_source(
        name="成人礼蓝牙耳机", price=268, url="https://example.test/x", fetcher=fetcher
    )
    assert check.source_verified is False
    assert check.note == "参考方向，未核验价格"


@pytest.mark.asyncio
async def test_check_source_marks_unrelated_page_as_unverified():
    async def fetcher(_: str) -> str:
        return "完全无关的新闻页面"

    check = await check_source(
        name="成人礼蓝牙耳机", price=268, url="https://example.test/x", fetcher=fetcher
    )
    assert check.source_verified is False
    assert check.note == "参考方向，未核验价格"


@pytest.mark.asyncio
async def test_check_source_reports_price_mismatch():
    async def fetcher(_: str) -> str:
        return "成人礼蓝牙耳机 售价 ¥999.00 现货"

    check = await check_source(
        name="成人礼蓝牙耳机", price=268, url="https://example.test/x", fetcher=fetcher
    )
    assert check.source_verified is True
    assert check.price_verified is False
    assert check.note == "来源已核验 · 价格未核验 · 页面显示有货"


def test_price_matches_requires_currency_or_unit():
    assert price_matches(268, "¥268")
    assert price_matches(268, "268元")
    assert not price_matches(268, "编号 268")


@pytest.mark.asyncio
async def test_verify_drafts_attaches_verification_to_evidence():
    draft = RecommendationDraft(
        gift_id=uuid4(),
        name="成人礼蓝牙耳机",
        category="数码",
        price=268,
        match_score=4.2,
        reason="理由",
        evidence={"phrase": "我女儿", "source_id": "relation"},
        caution="量力而行",
        tags=["数码"],
        source_title="来源",
        source_url="https://example.test/x",
        source_snippet="摘要",
    )

    async def fetcher(_: str) -> str:
        return "成人礼蓝牙耳机 ¥268"

    result = await verify_drafts([draft], fetcher=fetcher)
    assert result[0].evidence["verification"]["source_verified"] is True
    assert result[0].evidence["verification"]["price_verified"] is True


def test_private_urls_are_not_fetched():
    assert _is_public_url("http://127.0.0.1/") is False
    assert _is_public_url("file:///etc/passwd") is False
