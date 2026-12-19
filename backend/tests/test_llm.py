import json
from typing import Any

import httpx
import pytest

from app.integrations.llm import LLMError, OpenAICompatLLMClient, parse_json_object
from app.services.llm_flow import (
    extract_profile_with_llm,
    interview_with_llm,
)
from app.services.profile import ProfileData, ProfileFieldData, missing_labels
from app.services.prompts import build_extract_prompt, build_interview_prompt


class FakeClient:
    def __init__(self, response: dict[str, Any] | Exception) -> None:
        self.response = response
        self.calls: list[dict[str, Any]] = []

    async def complete_json(
        self, *, system: str, user: str, model: str | None = None
    ) -> dict[str, Any]:
        self.calls.append({"system": system, "user": user, "model": model})
        if isinstance(self.response, Exception):
            raise self.response
        return self.response


def make_fields() -> list[ProfileFieldData]:
    return [
        ProfileFieldData("tripod", "心愿", "三脚架", "一直没买三脚架"),
        ProfileFieldData("photography", "兴趣", "摄影", "她喜欢摄影"),
    ]


def test_parse_json_object_accepts_fence():
    assert parse_json_object('```json\n{"a": 1}\n```') == {"a": 1}
    with pytest.raises(LLMError):
        parse_json_object("not json")


@pytest.mark.asyncio
async def test_openai_compatible_client_posts_chat_completions():
    captured: dict[str, Any] = {}

    def handler(request: httpx.Request) -> httpx.Response:
        captured["url"] = str(request.url)
        captured["auth"] = request.headers.get("authorization")
        captured["body"] = json.loads(request.content)
        return httpx.Response(
            200,
            json={"choices": [{"message": {"content": '{"answer": "ok"}'}}]},
        )

    client = OpenAICompatLLMClient(
        base_url="https://llm.example/v1/",
        api_key="test-key",
        model="test-model",
        transport=httpx.MockTransport(handler),
    )
    result = await client.complete_json(system="system text", user="user text")

    assert result == {"answer": "ok"}
    assert captured["url"] == "https://llm.example/v1/chat/completions"
    assert captured["auth"] == "Bearer test-key"
    assert captured["body"]["model"] == "test-model"
    assert captured["body"]["messages"][0] == {"role": "system", "content": "system text"}


def test_prompts_are_preassembled_from_profile_and_fields():
    profile = ProfileData(relation="partner", occasion="birthday", budget_max=500)
    extract_prompt = build_extract_prompt(text="hi", profile=profile, fields=[])
    assert "<user_message>\nhi\n</user_message>" in extract_prompt
    assert '"budget_max": 500' in extract_prompt
    assert "missing" in build_interview_prompt(
        profile=profile, missing=["预算多少"], follow_up_count=1
    )


@pytest.mark.asyncio
async def test_llm_errors_fall_back_to_none():
    client = FakeClient(LLMError("timeout"))
    fields = make_fields()

    interviewed = await interview_with_llm(
        client, profile=ProfileData(), missing=["预算多少"], follow_up_count=0
    )
    assert interviewed is None
    extracted = await extract_profile_with_llm(
        client, text="hi", profile=ProfileData(), fields=fields
    )
    assert extracted is None


@pytest.mark.asyncio
async def test_extract_profile_with_llm_merges_profile_and_fields():
    payload = {
        "profile": {
            "recipient_name": "小周",
            "relation": "partner",
            "occasion": "birthday",
            "budget_min": None,
            "budget_max": 500,
            "interests": ["摄影"],
            "traits": [],
            "already_has": [],
            "taboos": [],
            "wishes": [],
            "gift_style": [],
        },
        "fields": [
            {"id": "relation", "label": "关系", "value": "女朋友", "quote": "女朋友小周"},
            {"id": "budget", "label": "预算", "value": "¥500 以内", "quote": "预算 500 以内"},
        ],
    }
    current = ProfileData(interests=["城市漫步"], gift_goal="维护关系")
    result = await extract_profile_with_llm(
        FakeClient(payload), text="女朋友小周下周生日，预算 500 以内", profile=current, fields=[]
    )
    assert result is not None
    profile, fields = result
    assert profile.recipient_name == "小周"
    assert profile.interests == ["城市漫步", "摄影"]
    assert profile.gift_goal == "维护关系"
    assert [field.id for field in fields] == ["relation", "budget"]


@pytest.mark.asyncio
async def test_interview_with_llm_returns_question_and_suggestions():
    client = FakeClient({"question": "她周末一般怎么过？", "suggestions": ["喜欢拍照"]})
    result = await interview_with_llm(
        client, profile=ProfileData(), missing=["兴趣或心愿"], follow_up_count=1
    )
    assert result == ("她周末一般怎么过？", ["喜欢拍照"])


@pytest.mark.asyncio
async def test_extract_profile_with_llm_accepts_condolence():
    payload = {"profile": {"occasion": "condolence"}, "fields": []}
    result = await extract_profile_with_llm(
        FakeClient(payload), text="白事", profile=ProfileData(), fields=[]
    )
    assert result is not None
    assert result[0].occasion == "condolence"


@pytest.mark.asyncio
async def test_extract_profile_with_llm_accepts_coming_of_age():
    payload = {"profile": {"occasion": "coming_of_age"}, "fields": []}
    result = await extract_profile_with_llm(
        FakeClient(payload), text="成人礼", profile=ProfileData(), fields=[]
    )
    assert result is not None
    assert result[0].occasion == "coming_of_age"


@pytest.mark.asyncio
async def test_unknown_occasion_is_ignored_without_discarding_other_fields():
    payload = {
        "profile": {"recipient_name": "琳琳", "relation": "child", "occasion": "adult_ceremony"},
        "fields": [{"id": "name", "label": "名字", "value": "琳琳", "quote": "琳琳明天成人礼"}],
    }
    result = await extract_profile_with_llm(
        FakeClient(payload), text="琳琳明天成人礼", profile=ProfileData(), fields=[]
    )
    assert result is not None
    profile, fields = result
    assert profile.occasion is None
    assert profile.occasion_text == "adult_ceremony"
    assert profile.recipient_name == "琳琳"
    assert [field.id for field in fields] == ["name"]


@pytest.mark.asyncio
async def test_unknown_occasion_is_kept_as_text():
    payload = {"profile": {"occasion": "谢师宴"}, "fields": []}
    result = await extract_profile_with_llm(
        FakeClient(payload), text="明天谢师宴", profile=ProfileData(), fields=[]
    )
    assert result is not None
    profile, _ = result
    assert profile.occasion is None
    assert profile.occasion_text == "谢师宴"
    assert "什么日子" not in missing_labels(profile)


@pytest.mark.asyncio
async def test_occasion_field_without_code_is_kept_as_text():
    payload = {
        "profile": {"recipient_name": "琳琳", "relation": "child"},
        "fields": [{"id": "occasion", "label": "场合", "value": "谢师宴", "quote": "下周谢师宴"}],
    }
    result = await extract_profile_with_llm(
        FakeClient(payload), text="下周谢师宴", profile=ProfileData(), fields=[]
    )
    assert result is not None
    profile, _ = result
    assert profile.occasion is None
    assert profile.occasion_text == "谢师宴"
    assert "什么日子" not in missing_labels(profile)


@pytest.mark.asyncio
async def test_purpose_field_fills_gift_goal_when_model_leaves_goal_empty():
    payload = {
        "profile": {"recipient_name": "琳琳", "relation": "child", "occasion": "coming_of_age"},
        "fields": [
            {
                "id": "encourage_learning",
                "label": "目的",
                "value": "鼓励她学点新东西",
                "quote": "想鼓励她学点新东西",
            }
        ],
    }
    current = ProfileData(recipient_name="琳琳", relation="child", occasion="coming_of_age")
    result = await extract_profile_with_llm(
        FakeClient(payload), text="想鼓励她学点新东西", profile=current, fields=[]
    )
    assert result is not None
    assert result[0].gift_goal == "鼓励她学点新东西"


@pytest.mark.asyncio
async def test_existing_purpose_field_fills_gift_goal_when_model_leaves_goal_empty():
    current = ProfileData(
        recipient_name="琳琳",
        relation="child",
        occasion="birthday",
        budget_min=300,
        budget_max=500,
    )
    existing = [
        ProfileFieldData("encourage_learning", "目的", "鼓励她学点新东西", "想鼓励她学点新东西")
    ]
    payload = {"profile": {"recipient_name": "琳琳", "relation": "child"}, "fields": []}
    result = await extract_profile_with_llm(
        FakeClient(payload), text="嗯", profile=current, fields=existing
    )
    assert result is not None
    assert result[0].gift_goal == "鼓励她学点新东西"
