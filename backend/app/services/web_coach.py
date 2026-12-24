"""Web-search-driven gift coaching: build queries, collect results, validate the model report."""

import asyncio
import logging
import re
from collections.abc import Callable
from dataclasses import dataclass
from typing import Any
from uuid import NAMESPACE_URL, uuid5

from app.integrations.llm import LLMClient, LLMError
from app.integrations.web_search import SearchResult, SearchRuntime, WebSearchError, search_web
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
    *,
    runtime: SearchRuntime,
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
                found = await search_web(query, runtime, limit=per_query_limit)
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


def _normalize_term(value: str) -> str:
    return re.sub(r"[\s，,。.;；、]", "", value).lower()


def _taboo_terms(value: str) -> list[str]:
    text = value.strip()
    for suffix in ("敏感", "过敏"):
        if text.endswith(suffix):
            base = text[: -len(suffix)].strip()
            if base == "香味":
                return ["香"]
            return [base] if base else []
    return [text] if text else []


def profile_conflict(name: str, category: str, tags: list[str], profile: ProfileData) -> str | None:
    """Literal conflict check against stated taboos and already-owned items."""
    haystack = _normalize_term(" ".join([name, category, *tags]))
    for taboo in profile.taboos:
        for term in _taboo_terms(taboo):
            if term and _normalize_term(term) in haystack:
                return f"与禁忌「{taboo}」冲突"
    gift_name = _normalize_term(name)
    for owned in profile.already_has:
        item = _normalize_term(owned)
        if item and (gift_name == item or gift_name.endswith(item) or item.endswith(gift_name)):
            return f"与已有物品「{owned}」重复"
    return None


def check_recommendation(
    item: dict[str, Any],
    *,
    results_by_url: dict[str, SearchResult],
    fields_by_id: dict[str, ProfileFieldData],
    profile: ProfileData | None = None,
    user_texts: list[str] | None = None,
    seen_urls: set[str] | None = None,
) -> tuple[RecommendationDraft | None, str | None]:
    """Validate one model recommendation and build its draft, or return why it failed."""
    name = _text(item.get("name"))
    category = _text(item.get("category")) or "其他"
    reason = _text(item.get("reason"))
    source_url = _text(item.get("source_url"))
    source = results_by_url.get(source_url or "")
    score = _score(item.get("match_score"))
    if name is None:
        return None, "缺少礼物名称"
    if reason is None:
        return None, "缺少推荐理由"
    if source is None:
        return None, "来源 URL 不在本轮搜索结果中"
    if seen_urls is not None and source.url in seen_urls:
        return None, "来源 URL 与前面的推荐重复"
    if score is None:
        return None, "match_score 缺失或不是数字"

    price = item.get("price")
    price = (
        int(price) if isinstance(price, int) and not isinstance(price, bool) and price >= 0 else 0
    )
    tags = item.get("tags")
    tag_list = [tag for tag in tags if isinstance(tag, str)] if isinstance(tags, list) else []
    tag_list = tag_list[:4] or [category]

    if profile is not None and price > 0:
        if profile.budget_min is not None and price < profile.budget_min:
            return None, f"价格 {price} 元低于预算下限 {profile.budget_min} 元"
        if profile.budget_max is not None and price > profile.budget_max:
            return None, f"价格 {price} 元高于预算上限 {profile.budget_max} 元"
    if profile is not None:
        conflict = profile_conflict(name, category, tag_list, profile)
        if conflict is not None:
            return None, conflict

    evidence_field = fields_by_id.get(str(item.get("evidence_source_id", "")))
    if evidence_field is None:
        return None, "evidence_source_id 不在已知字段中"
    if not evidence_field.quote:
        return None, "引文为空"
    if evidence_field.quote not in reason:
        return None, f"reason 未包含引文「{evidence_field.quote}」"
    if user_texts is not None and not any(evidence_field.quote in text for text in user_texts):
        return None, f"引文「{evidence_field.quote}」不是用户原话"

    draft = RecommendationDraft(
        gift_id=uuid5(NAMESPACE_URL, f"gift-agent:web:{source.url}:{name}"),
        name=name,
        category=category,
        price=price,
        match_score=round(max(1.0, min(5.0, score)), 1),
        reason=reason,
        evidence={"phrase": evidence_field.quote, "source_id": evidence_field.id},
        caution=_text(item.get("caution")) or "下单或联系前确认规格、价格与退换政策。",
        tags=tag_list,
        source_title=source.title,
        source_url=source.url,
        source_snippet=source.snippet,
    )
    return draft, None


def _validate_web_coach_detailed(
    data: dict[str, Any],
    *,
    results: list[SearchResult],
    fields: list[ProfileFieldData],
    profile: ProfileData | None = None,
    user_texts: list[str] | None = None,
) -> tuple[WebCoachResult | None, str | None]:
    coach_raw = data.get("coach")
    if not isinstance(coach_raw, dict):
        return None, "缺少 coach 对象"
    coach_values = {key: _text(coach_raw.get(key)) for key in COACH_FIELDS}
    if any(value is None for value in coach_values.values()):
        return None, "coach 六段内容不完整"
    if not coach_values["relationship_read"] or not coach_values["if_not_met"]:
        return None, "coach 六段内容不完整"
    coach = CoachOut(**{key: str(value) for key, value in coach_values.items()})

    raw = data.get("recommendations")
    if not isinstance(raw, list) or not 3 <= len(raw) <= 5:
        return None, "recommendations 需要 3–5 条"
    results_by_url = {result.url: result for result in results}
    fields_by_id = {field.id: field for field in fields}
    seen_urls: set[str] = set()
    drafts: list[RecommendationDraft] = []
    for index, item in enumerate(raw, start=1):
        if not isinstance(item, dict):
            return None, f"第 {index} 条推荐格式不对"
        draft, error = check_recommendation(
            item,
            results_by_url=results_by_url,
            fields_by_id=fields_by_id,
            profile=profile,
            user_texts=user_texts,
            seen_urls=seen_urls,
        )
        if draft is None:
            return None, f"第 {index} 条：{error}"
        seen_urls.add(draft.source_url or "")
        drafts.append(draft)

    drafts.sort(key=lambda draft: (-draft.match_score, draft.price, draft.name))
    for category in {draft.category for draft in drafts}:
        if sum(draft.category == category for draft in drafts) > 2:
            return None, f"品类「{category}」超过 2 条"
    if len({draft.category for draft in drafts[:3]}) < 2:
        return None, "前 3 条至少需要 2 个不同品类"
    reply = _text(data.get("reply")) or "已经整理好送礼策略和礼物方向。"
    return WebCoachResult(drafts=drafts, coach=coach, reply=reply), None


def validate_web_coach(
    data: dict[str, Any],
    *,
    results: list[SearchResult],
    fields: list[ProfileFieldData],
    profile: ProfileData | None = None,
    user_texts: list[str] | None = None,
) -> WebCoachResult | None:
    result, _ = _validate_web_coach_detailed(
        data, results=results, fields=fields, profile=profile, user_texts=user_texts
    )
    return result


async def generate_web_coach(
    client: LLMClient,
    *,
    profile: ProfileData,
    fields: list[ProfileFieldData],
    results: list[SearchResult],
    user_texts: list[str] | None = None,
    model: str | None = None,
    on_progress: Callable[[str, str, str | None], None] | None = None,
) -> WebCoachResult | None:
    prompt = build_web_coach_prompt(profile=profile, fields=fields, results=results)
    feedback: str | None = None
    for attempt in range(COACH_ATTEMPTS):
        user_prompt = prompt
        if feedback is not None:
            user_prompt = (
                prompt
                + "\n<validation_feedback>\n上一次输出未通过校验："
                + feedback
                + "。请修正这些问题并重新输出完整 JSON。\n</validation_feedback>"
            )
        try:
            data = await client.complete_json(
                system=WEB_COACH_SYSTEM, user=user_prompt, model=model
            )
        except LLMError as exc:
            logger.warning(
                "web coach model call failed (attempt %d): %s", attempt + 1, type(exc).__name__
            )
            if on_progress is not None and attempt < COACH_ATTEMPTS - 1:
                on_progress("compose", "running", "模型繁忙，正在重试…")
            continue
        result, error = _validate_web_coach_detailed(
            data,
            results=results,
            fields=fields,
            profile=profile,
            user_texts=user_texts,
        )
        if result is not None:
            return result
        feedback = error or "输出格式不合规"
        logger.warning(
            "web coach model returned invalid output (attempt %d): %s", attempt + 1, error
        )
        if on_progress is not None and attempt < COACH_ATTEMPTS - 1:
            on_progress("compose", "running", "上一版没通过校验，正在重写…")
    return None
