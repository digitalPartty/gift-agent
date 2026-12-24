from types import SimpleNamespace
from uuid import uuid4

from app.services.favorites import gift_snapshot, recommendation_snapshot
from app.services.profile import (
    ProfileData,
    ProfileFieldData,
    profile_fields_from_data,
    reconcile_profile,
)


def test_profile_fields_from_data_rebuilds_saved_profile() -> None:
    fields = profile_fields_from_data(
        {
            "recipient_name": "小周",
            "relation": "partner",
            "occasion": "birthday",
            "occasion_text": "生日",
            "budget_min": None,
            "budget_max": 500,
            "interests": ["摄影"],
            "traits": ["细心"],
            "already_has": ["相机"],
            "taboos": ["香味敏感"],
            "wishes": ["三脚架"],
            "gift_style": ["实用"],
            "gift_goal": "表达心意",
        }
    )
    by_id = {field["id"]: field for field in fields}
    assert by_id["name"]["value"] == "小周"
    assert by_id["relation"]["value"] == "伴侣"
    assert by_id["occasion"]["value"] == "生日"
    assert by_id["budget"]["value"] == "¥500 以内"
    assert by_id["goal"]["value"] == "表达心意"
    assert by_id["photography"]["value"] == "摄影"
    labelled_values = {(field["label"], field["value"]) for field in fields}
    assert ("已有", "相机") in labelled_values
    assert ("禁忌", "香味敏感") in labelled_values
    assert ("心愿", "三脚架") in labelled_values
    assert ("特点", "细心") in labelled_values
    assert ("风格", "实用") in labelled_values
    assert all(set(field) == {"id", "label", "value", "quote"} for field in fields)
    assert fields == profile_fields_from_data(
        {
            "recipient_name": "小周",
            "relation": "partner",
            "occasion": "birthday",
            "occasion_text": "生日",
            "budget_max": 500,
            "interests": ["摄影"],
            "traits": ["细心"],
            "already_has": ["相机"],
            "taboos": ["香味敏感"],
            "wishes": ["三脚架"],
            "gift_style": ["实用"],
            "gift_goal": "表达心意",
        }
    )

    evidence = [ProfileFieldData(**field) for field in fields]
    restored = reconcile_profile(ProfileData(), evidence)
    assert restored.relation == "partner"
    assert restored.occasion == "birthday"
    assert restored.budget_max == 500
    assert restored.gift_goal == "表达心意"


def test_profile_fields_from_data_handles_empty_profile() -> None:
    assert profile_fields_from_data({}) == []
    assert profile_fields_from_data(None) == []


def test_recommendation_snapshot_contains_card_fields_and_verification() -> None:
    rec = SimpleNamespace(
        id=uuid4(),
        conversation_id=uuid4(),
        gift_id=uuid4(),
        gift_name="相机",
        category="数码",
        price=999,
        match_score=4.2,
        reason="因为她喜欢摄影",
        caution="先确认型号",
        tags=["摄影", "实用"],
        source_title="来源标题",
        source_url="https://example.test/a",
        source_snippet="来源摘要",
        evidence={
            "phrase": "摄影",
            "source_id": "photography",
            "verification": {
                "source_verified": True,
                "price_verified": False,
                "in_stock": None,
                "note": "已核验来源",
            },
        },
    )
    snapshot = recommendation_snapshot(rec)
    assert snapshot["id"] == str(rec.id)
    assert snapshot["conversation_id"] == str(rec.conversation_id)
    assert snapshot["gift_id"] == str(rec.gift_id)
    assert snapshot["name"] == "相机"
    assert snapshot["category"] == "数码"
    assert snapshot["price"] == 999
    assert snapshot["match_score"] == 4.2
    assert snapshot["reason"] == "因为她喜欢摄影"
    assert snapshot["caution"] == "先确认型号"
    assert snapshot["tags"] == ["摄影", "实用"]
    assert snapshot["source"] == {
        "title": "来源标题",
        "url": "https://example.test/a",
        "snippet": "来源摘要",
    }
    assert snapshot["verification"] == {
        "source_verified": True,
        "price_verified": False,
        "in_stock": None,
        "note": "已核验来源",
    }


def test_recommendation_snapshot_omits_absent_verification_and_source() -> None:
    rec = SimpleNamespace(
        id=uuid4(),
        conversation_id=uuid4(),
        gift_id=uuid4(),
        gift_name="礼物方向",
        category="其他",
        price=0,
        match_score=4.0,
        reason="理由",
        caution="注意",
        tags=[],
        source_title=None,
        source_url=None,
        source_snippet=None,
        evidence={},
    )
    snapshot = recommendation_snapshot(rec)
    assert snapshot["source"] is None
    assert "verification" not in snapshot


def test_gift_snapshot_contains_catalog_fields() -> None:
    gift = SimpleNamespace(
        id=uuid4(),
        name="礼物库礼物",
        category="实用",
        price=199,
        currency="CNY",
        description="礼物描述",
        tags=["实用"],
        image_url="https://example.test/gift.png",
        buy_url="https://example.test/buy",
    )
    assert gift_snapshot(gift) == {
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
