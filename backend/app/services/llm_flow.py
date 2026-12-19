"""LLM-backed profile extraction and interview steps.

Every function returns None on any model or validation problem so the caller can
fall back to the deterministic rules without failing the conversation turn.
"""

import logging
from typing import Any

from app.integrations.llm import LLMClient, LLMError
from app.services.profile import (
    OCCASION_LABELS,
    ProfileData,
    ProfileFieldData,
    merge_profile_fields,
    reconcile_profile,
)
from app.services.prompts import (
    EXTRACT_SYSTEM,
    INTERVIEW_SYSTEM,
    build_extract_prompt,
    build_interview_prompt,
)

logger = logging.getLogger(__name__)

ALLOWED_RELATIONS = {
    "partner",
    "friend",
    "parent",
    "colleague",
    "superior",
    "child",
    "teacher",
    "other",
}
ALLOWED_OCCASIONS = {
    "birthday",
    "anniversary",
    "festival",
    "graduation",
    "coming_of_age",
    "wedding",
    "housewarming",
    "visit",
    "thank_you",
    "maintenance",
    "condolence",
}


def _text(value: Any) -> str | None:
    if isinstance(value, str) and value.strip():
        return value.strip()
    return None


def _string_list(value: Any) -> list[str]:
    if not isinstance(value, list):
        return []
    return [item.strip() for item in value if isinstance(item, str) and item.strip()]


def _merge_profile(current: ProfileData, incoming: ProfileData) -> ProfileData:
    occasion_text = incoming.occasion_text
    if incoming.occasion and incoming.occasion != current.occasion and not occasion_text:
        occasion_text = OCCASION_LABELS.get(incoming.occasion, incoming.occasion)
    return ProfileData(
        recipient_name=incoming.recipient_name or current.recipient_name,
        relation=incoming.relation or current.relation,
        occasion=incoming.occasion or current.occasion,
        occasion_text=occasion_text or current.occasion_text,
        budget_min=incoming.budget_min if incoming.budget_min is not None else current.budget_min,
        budget_max=incoming.budget_max if incoming.budget_max is not None else current.budget_max,
        interests=list(dict.fromkeys([*current.interests, *incoming.interests])),
        traits=list(dict.fromkeys([*current.traits, *incoming.traits])),
        already_has=list(dict.fromkeys([*current.already_has, *incoming.already_has])),
        taboos=list(dict.fromkeys([*current.taboos, *incoming.taboos])),
        wishes=list(dict.fromkeys([*current.wishes, *incoming.wishes])),
        gift_style=list(dict.fromkeys([*current.gift_style, *incoming.gift_style])),
        gift_goal=incoming.gift_goal or current.gift_goal,
    )


def _incoming_fields(raw: Any) -> list[ProfileFieldData]:
    if not isinstance(raw, list):
        return []
    fields: list[ProfileFieldData] = []
    for item in raw:
        if not isinstance(item, dict):
            continue
        field_id = _text(item.get("id"))
        label = _text(item.get("label"))
        value = _text(item.get("value"))
        quote = _text(item.get("quote"))
        if field_id and label and value and quote:
            fields.append(ProfileFieldData(field_id, label, value, quote))
    return fields


async def extract_profile_with_llm(
    client: LLMClient,
    *,
    text: str,
    profile: ProfileData,
    fields: list[ProfileFieldData],
    model: str | None = None,
) -> tuple[ProfileData, list[ProfileFieldData]] | None:
    try:
        data = await client.complete_json(
            system=EXTRACT_SYSTEM,
            user=build_extract_prompt(text=text, profile=profile, fields=fields),
            model=model,
        )
    except LLMError as exc:
        logger.warning("llm profile extraction failed: %s", type(exc).__name__)
        return None
    raw_profile = data.get("profile")
    if not isinstance(raw_profile, dict):
        return None
    relation = raw_profile.get("relation")
    if relation is not None and (
        not isinstance(relation, str) or relation not in ALLOWED_RELATIONS
    ):
        logger.warning("llm profile extraction returned an unknown relation; ignored")
        raw_profile = {**raw_profile, "relation": None}
    occasion = raw_profile.get("occasion")
    if occasion is not None and (
        not isinstance(occasion, str) or occasion not in ALLOWED_OCCASIONS
    ):
        logger.warning("llm profile extraction returned an unknown occasion; kept as text")
        raw_profile = {**raw_profile, "occasion": None}
        if isinstance(occasion, str) and occasion.strip():
            existing_text = raw_profile.get("occasion_text")
            if not (isinstance(existing_text, str) and existing_text.strip()):
                raw_profile["occasion_text"] = occasion.strip()
    incoming = ProfileData.from_dict(raw_profile)
    merged = _merge_profile(profile, incoming)
    incoming_fields = _incoming_fields(data.get("fields"))
    merged_fields = merge_profile_fields([field.to_dict() for field in fields], incoming_fields)
    merged = reconcile_profile(merged, merged_fields)
    return merged, merged_fields


async def interview_with_llm(
    client: LLMClient,
    *,
    profile: ProfileData,
    missing: list[str],
    follow_up_count: int,
    model: str | None = None,
) -> tuple[str, list[str]] | None:
    try:
        data = await client.complete_json(
            system=INTERVIEW_SYSTEM,
            user=build_interview_prompt(
                profile=profile, missing=missing, follow_up_count=follow_up_count
            ),
            model=model,
        )
    except LLMError as exc:
        logger.warning("llm interview failed: %s", type(exc).__name__)
        return None
    question = _text(data.get("question"))
    if question is None or len(question) > 120:
        return None
    suggestions = _string_list(data.get("suggestions"))[:3]
    return question, suggestions
