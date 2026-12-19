"""Web-search-driven gift coaching: build queries, collect results, validate the model report."""

import asyncio
import logging
from collections.abc import Callable
from dataclasses import dataclass
from typing import Any
from uuid import NAMESPACE_URL, uuid5

from app.integrations.llm import LLMClient, LLMError
from app.integrations.web_search import SearchResult, WebSearchError, search_web
from app.schemas.chat import CoachOut
from app.services.profile import OCCASION_LABELS, RELATION_LABELS, ProfileData, ProfileFieldData
from app.services.prompts import WEB_COACH_SYSTEM, build_web_coach_prompt
from app.services.recommendation_draft import RecommendationDraft

logger = logging.getLogger(__name__)

SEARCH_ATTEMPTS = 4
COACH_ATTEMPTS = 3

COACH_FIELDS = (
    "relationship_read",
    "what_you_gain",
    "how_to_give",
    "script",
    "if_not_met",
    "boundaries",
)


@dataclass
class WebCoachResult:
    drafts: list[RecommendationDraft]
    coach: CoachOut
    reply: str


def build_search_queries(profile: ProfileData) -> list[str]:
    relation = RELATION_LABELS.get(profile.relation or "", "TA")
    occasion = profile.occasion_text or OCCASION_LABELS.get(profile.occasion or "", "送礼")
    budget = ""
    if profile.budget_max is not None:
        budget = f" {profile.budget_max}元以内"
    elif profile.budget_min is not None:
        budget = f" {profile.budget_min}元以上"
    if profile.occasion == "condolence":
        queries = [f"{relation}白事 随礼 送什么{budget}", f"{relation}白事 慰问 注意什么 礼节"]
    else:
        queries = [f"送{relation}{occasion}礼物推荐{budget}"]
    if profile.gift_goal:
        queries.append(f"送{relation}礼物 {profile.gift_goal} 注意什么")
    queries.append(f"送{relation}礼物 怎么送 得体 人情世故")
    if profile.interests:
        queries.append(f"{profile.interests[0]} 礼物 推荐")
    return list(dict.fromkeys(queries))[:3]


async def gather_search_results(
    queries: list[str],
    per_query_limit: int = 5,
    max_total: int = 12,
    on_progress: Callable[[str, str, str | None], None] | None = None,
) -> list[SearchResult]:
    results: list[SearchResult] = []
    seen: set[str] = set()
    last_error: str | None = None
    for index, query in enumerate(queries):
        found: list[SearchResult] = []
        for attempt in range(SEARCH_ATTEMPTS):
            try:
                found = await search_web(query, limit=per_query_limit)
                break
            except WebSearchError as exc:
                last_error = str(exc)
                logger.warning("web search failed (attempt %d): %s", attempt + 1, exc)
                if attempt < SEARCH_ATTEMPTS - 1:
                    await asyncio.sleep(0.4 * (attempt + 1))
        for result in found:
            if result.url in seen:
                continue
            seen.add(result.url)
            results.append(result)
            if len(results) >= max_total:
                return results
        if on_progress is not None and found:
            on_progress(
                "search",
                "running",
                f"已找到 {len(results)} 条参考来源 · "
                f"正在搜索第 {index + 1}/{len(queries)} 组关键词…",
            )
    if not results:
        raise WebSearchError(last_error or "联网搜索没有返回可用结果")
    return results


def _text(value: Any) -> str | None:
    if isinstance(value, str) and value.strip():
        return value.strip()
    return None


def _score(value: Any) -> float | None:
    if isinstance(value, bool) or not isinstance(value, int | float):
        return None
    return float(value)


def validate_web_coach(
    data: dict[str, Any],
    *,
    results: list[SearchResult],
    fields: list[ProfileFieldData],
) -> WebCoachResult | None:
    coach_raw = data.get("coach")
    if not isinstance(coach_raw, dict):
        return None
    coach_values = {key: _text(coach_raw.get(key)) for key in COACH_FIELDS}
    if any(value is None for value in coach_values.values()):
        return None
    if not coach_values["relationship_read"] or not coach_values["if_not_met"]:
        return None
    coach = CoachOut(**{key: str(value) for key, value in coach_values.items()})

    raw = data.get("recommendations")
    if not isinstance(raw, list) or not 3 <= len(raw) <= 5:
        return None
    result_by_url = {result.url: result for result in results}
    field_by_id = {field.id: field for field in fields}
    seen_urls: set[str] = set()
    drafts: list[RecommendationDraft] = []
    for item in raw:
        if not isinstance(item, dict):
            return None
        name = _text(item.get("name"))
        category = _text(item.get("category")) or "其他"
        reason = _text(item.get("reason"))
        source_url = _text(item.get("source_url"))
        source = result_by_url.get(source_url or "")
        score = _score(item.get("match_score"))
        if name is None or reason is None or source is None or score is None:
            return None
        if source.url in seen_urls:
            return None
        seen_urls.add(source.url)
        evidence_field = field_by_id.get(str(item.get("evidence_source_id", "")))
        if evidence_field is None or evidence_field.quote not in reason:
            return None
        price = item.get("price")
        price = (
            int(price)
            if isinstance(price, int) and not isinstance(price, bool) and price >= 0
            else 0
        )
        tags = item.get("tags")
        tag_list = [tag for tag in tags if isinstance(tag, str)] if isinstance(tags, list) else []
        drafts.append(
            RecommendationDraft(
                gift_id=uuid5(NAMESPACE_URL, f"gift-agent:web:{source.url}:{name}"),
                name=name,
                category=category,
                price=price,
                match_score=round(max(1.0, min(5.0, score)), 1),
                reason=reason,
                evidence={"phrase": evidence_field.quote, "source_id": evidence_field.id},
                caution=_text(item.get("caution")) or "下单或联系前确认规格、价格与退换政策。",
                tags=tag_list[:4] or [category],
                source_title=source.title,
                source_url=source.url,
                source_snippet=source.snippet,
            )
        )
    drafts.sort(key=lambda draft: (-draft.match_score, draft.price, draft.name))
    for category in {draft.category for draft in drafts}:
        if sum(draft.category == category for draft in drafts) > 2:
            return None
    if len({draft.category for draft in drafts[:3]}) < 2:
        return None
    reply = _text(data.get("reply")) or "已经整理好送礼策略和礼物方向。"
    return WebCoachResult(drafts=drafts, coach=coach, reply=reply)


async def generate_web_coach(
    client: LLMClient,
    *,
    profile: ProfileData,
    fields: list[ProfileFieldData],
    results: list[SearchResult],
    model: str | None = None,
    on_progress: Callable[[str, str, str | None], None] | None = None,
) -> WebCoachResult | None:
    prompt = build_web_coach_prompt(profile=profile, fields=fields, results=results)
    for attempt in range(COACH_ATTEMPTS):
        try:
            data = await client.complete_json(system=WEB_COACH_SYSTEM, user=prompt, model=model)
        except LLMError as exc:
            logger.warning(
                "web coach model call failed (attempt %d): %s", attempt + 1, type(exc).__name__
            )
            if on_progress is not None and attempt < COACH_ATTEMPTS - 1:
                on_progress("compose", "running", "模型繁忙，正在重试…")
            continue
        result = validate_web_coach(data, results=results, fields=fields)
        if result is not None:
            return result
        logger.warning(
            "web coach model returned invalid structured output (attempt %d)", attempt + 1
        )
        if on_progress is not None and attempt < COACH_ATTEMPTS - 1:
            on_progress("compose", "running", "上一版没通过校验，正在重写…")
    return None
