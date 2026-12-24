import re
from collections.abc import Callable, Mapping
from dataclasses import dataclass
from datetime import timedelta
from typing import Any, cast
from uuid import UUID

from sqlalchemy import ColumnElement, delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.config import get_settings
from app.db.models import Conversation, Message, Recipient, Recommendation, User, utcnow
from app.schemas.chat import (
    ChatMessageOut,
    CoachOut,
    ConversationDetail,
    ConversationSummary,
    EvidenceOut,
    GiftBriefOut,
    ProfileFieldOut,
    RecommendationOut,
    RecommendationSourceOut,
    RecommendationVerificationOut,
    SessionStage,
)
from app.schemas.common import Page
from app.services.errors import ConfigurationError, InvalidInputError, NotFoundError
from app.services.favorites import favorite_ids_for
from app.services.llm_flow import extract_profile_with_llm, interview_with_llm
from app.services.llm_providers import build_client_for_runtime
from app.services.profile import (
    RELATION_LABELS,
    ProfileData,
    ProfileFieldData,
    extract_profile,
    merge_profile_fields,
    missing_labels,
    next_question,
    profile_fields_from_data,
    reconcile_profile,
    repair_field_quotes,
    suggestions_for,
)
from app.services.recommendation_draft import RecommendationDraft
from app.services.resources import resolve_user_llm_runtime, resolve_user_search_runtime
from app.services.source_check import verify_drafts
from app.services.web_coach import (
    WebCoachResult,
    build_search_queries,
    gather_search_results,
    generate_web_coach,
)

GREETING = "先不急着挑礼物。说说 TA 是谁、什么日子，预算大概多少？"
EMPTY_MISSING = ["给谁", "什么日子", "预算多少"]
CONFIRM_SUGGESTION = "需要，帮我生成"
VALID_STAGES = {"empty", "interview", "ready", "generating", "done"}


def _is_confirmation(text: str) -> bool:
    """Whether a reply to the generation prompt is a simple yes."""
    cleaned = re.sub(r"[\s,，。.!！?？~～…、]+", "", text).lower()
    if not cleaned or len(cleaned) > 20:
        return False
    if any(word in cleaned for word in ("不", "别", "算了", "等等", "再说")):
        return False
    if re.fullmatch(r"(嗯|对|好|行|是|要|ok|yes|y)+", cleaned):
        return True
    return any(
        word in cleaned for word in ("需要", "好的", "可以", "生成", "开始", "来吧", "谢谢", "是的")
    )


def _stage(value: str) -> SessionStage:
    return cast(SessionStage, value) if value in VALID_STAGES else "empty"


@dataclass
class TurnResult:
    user_message: ChatMessageOut
    assistant_message: ChatMessageOut
    pre_brief: GiftBriefOut
    brief: GiftBriefOut
    suggestions: list[str]
    recommendations: list[RecommendationOut]
    auto_generate: bool = False


def _profile_field_out(field: ProfileFieldData) -> ProfileFieldOut:
    return ProfileFieldOut(id=field.id, label=field.label, value=field.value, quote=field.quote)


def _brief_title(profile: ProfileData, fields: list[ProfileFieldData]) -> str:
    occasion = (
        next((field.value for field in fields if field.id == "occasion"), None)
        or profile.occasion_text
    )
    relation = next((field.value for field in fields if field.id == "relation"), None)
    if profile.recipient_name and occasion:
        return f"给{profile.recipient_name}的{occasion}礼物"
    if profile.recipient_name:
        return f"给{profile.recipient_name}的礼物"
    if relation and occasion:
        return f"给{relation}的{occasion}礼物"
    if relation:
        return f"给{relation}的礼物"
    return "礼物提案"


def _brief_meta(profile: ProfileData, fields: list[ProfileFieldData]) -> list[str]:
    meta: list[str] = []
    occasion = (
        next((field.value for field in fields if field.id == "occasion"), None)
        or profile.occasion_text
    )
    if occasion:
        meta.append(occasion)
    budget = next((field.value for field in fields if field.id == "budget"), None)
    if budget:
        meta.append(f"预算 {budget}")
    return meta


def _build_brief(
    profile: ProfileData,
    fields: list[ProfileFieldData],
    recommendations: list[RecommendationOut],
    stage: SessionStage,
    missing: list[str],
    progress: str | None = None,
    coach: CoachOut | None = None,
) -> GiftBriefOut:
    relation = next((field.value for field in fields if field.id == "relation"), None)
    recipient = profile.recipient_name or relation or "TA"
    priority = {"relation": 0, "occasion": 1, "budget": 2}
    ordered_fields = sorted(
        enumerate(fields), key=lambda item: (priority.get(item[1].id, 10), item[0])
    )
    return GiftBriefOut(
        title=_brief_title(profile, fields),
        recipient=recipient,
        meta=_brief_meta(profile, fields),
        fields=[_profile_field_out(field) for _, field in ordered_fields],
        missing=missing if stage == "interview" else [],
        recommendations=recommendations,
        stage=stage,
        progress=progress,
        coach=coach,
    )


def _recommendation_out(rec: Recommendation, favorite_id: UUID | None = None) -> RecommendationOut:
    evidence = rec.evidence if isinstance(rec.evidence, dict) else {}
    return RecommendationOut(
        id=rec.id,
        favorite_id=favorite_id,
        gift_id=rec.gift_id,
        name=rec.gift_name,
        category=rec.category,
        price=rec.price,
        match_score=rec.match_score,
        reason=rec.reason,
        evidence=EvidenceOut(
            phrase=str(evidence.get("phrase", "")),
            source_id=str(evidence.get("source_id", "")),
        ),
        caution=rec.caution,
        tags=list(rec.tags),
        source=(
            RecommendationSourceOut(
                title=rec.source_title or "",
                url=rec.source_url or "",
                snippet=rec.source_snippet or "",
            )
            if rec.source_url
            else None
        ),
        verification=_verification_out(evidence)
        or RecommendationVerificationOut(note="参考方向，未核验价格"),
    )


def _verification_out(evidence: Mapping[str, object]) -> RecommendationVerificationOut | None:
    raw = evidence.get("verification")
    if not isinstance(raw, dict):
        return None
    try:
        return RecommendationVerificationOut.model_validate(raw)
    except ValueError:
        return None


def _message_out(message: Message) -> ChatMessageOut:
    role = "user" if message.role == "user" else "agent"
    return ChatMessageOut(
        id=message.id,
        role=role,
        content=message.content,
        created_at=message.created_at,
    )


def _fields_from_raw(raw_fields: object) -> list[ProfileFieldData]:
    fields: list[ProfileFieldData] = []
    if not isinstance(raw_fields, list):
        return fields
    for raw in raw_fields:
        if not isinstance(raw, dict):
            continue
        field_id = raw.get("id")
        label = raw.get("label")
        value = raw.get("value")
        quote = raw.get("quote")
        if all(isinstance(part, str) for part in (field_id, label, value, quote)):
            fields.append(ProfileFieldData(str(field_id), str(label), str(value), str(quote)))
    return fields


def _fields_from_conversation(conversation: Conversation) -> list[ProfileFieldData]:
    return _fields_from_raw(conversation.profile_fields)


def _recipient_profile(recipient: Recipient) -> dict[str, Any]:
    data: dict[str, Any] = dict(recipient.profile) if isinstance(recipient.profile, dict) else {}
    if recipient.name and not data.get("recipient_name"):
        data["recipient_name"] = recipient.name
    if recipient.relation and not data.get("relation"):
        data["relation"] = recipient.relation
    return data


def _coach_out(value: object) -> CoachOut | None:
    if not isinstance(value, dict) or not value:
        return None
    try:
        return CoachOut.model_validate(value)
    except ValueError:
        return None


def _detail_from(
    conversation: Conversation,
    messages: list[Message],
    recommendations: list[Recommendation],
    favorites: Mapping[UUID, UUID] | None = None,
) -> ConversationDetail:
    stage = _stage(conversation.stage)
    fields = _fields_from_conversation(conversation)
    fields = repair_field_quotes(
        fields, [message.content for message in messages if message.role == "user"]
    )
    profile = reconcile_profile(ProfileData.from_dict(conversation.profile), fields)
    missing = list(conversation.missing)
    suggestions = list(conversation.suggestions)
    if stage == "interview":
        missing = missing_labels(profile)
        if not missing:
            stage = "ready"
            suggestions = [CONFIRM_SUGGESTION]
    favorite_ids = favorites or {}
    recs = [_recommendation_out(rec, favorite_ids.get(rec.id)) for rec in recommendations]
    brief = _build_brief(
        profile,
        fields,
        recs,
        stage,
        missing,
        coach=_coach_out(conversation.coach),
    )
    return ConversationDetail(
        id=conversation.id,
        thread_id=conversation.thread_id,
        title=conversation.title,
        stage=stage,
        messages=[_message_out(message) for message in messages],
        brief=brief,
        suggestions=suggestions,
        recipient_id=conversation.recipient_id,
        created_at=conversation.created_at,
        updated_at=conversation.updated_at,
    )


def _summary_from(conversation: Conversation) -> ConversationSummary:
    stage = _stage(conversation.stage)
    if stage == "interview":
        fields = _fields_from_conversation(conversation)
        profile = reconcile_profile(ProfileData.from_dict(conversation.profile), fields)
        if not missing_labels(profile):
            stage = "ready"
    recipient_name = conversation.recipient.name if conversation.recipient else None
    return ConversationSummary(
        id=conversation.id,
        thread_id=conversation.thread_id,
        title=conversation.title,
        stage=stage,
        recipient_name=recipient_name,
        message_count=len(conversation.messages),
        recommendation_count=len(conversation.recommendations),
        created_at=conversation.created_at,
        updated_at=conversation.updated_at,
    )


async def create_conversation(
    session: AsyncSession,
    user_id: UUID,
    title: str | None = None,
    recipient_id: UUID | None = None,
) -> ConversationDetail:
    recipient: Recipient | None = None
    if recipient_id is not None:
        recipient = await session.scalar(
            select(Recipient).where(Recipient.id == recipient_id, Recipient.user_id == user_id)
        )
        if recipient is None:
            raise NotFoundError("recipient not found")

    profile = ProfileData()
    fields: list[ProfileFieldData] = []
    if recipient is not None:
        saved_profile = _recipient_profile(recipient)
        profile = ProfileData.from_dict(saved_profile)
        fields = _fields_from_raw(profile_fields_from_data(saved_profile))
        profile = reconcile_profile(profile, fields)

    if fields:
        missing = missing_labels(profile)
        if missing:
            stage: SessionStage = "interview"
            suggestions = suggestions_for(profile, missing)
        else:
            stage = "ready"
            suggestions = [CONFIRM_SUGGESTION]
    else:
        missing = list(EMPTY_MISSING)
        stage = "empty"
        suggestions = []

    conversation = Conversation(
        user_id=user_id,
        title=(title or "").strip() or "新对话",
        stage=stage,
        profile=profile.to_dict() if fields else {},
        profile_fields=[field.to_dict() for field in fields],
        missing=missing,
        suggestions=suggestions,
        coach={},
        recipient_id=recipient.id if recipient is not None else None,
    )
    greeting = Message(role="agent", content=GREETING, created_at=utcnow())
    conversation.messages.append(greeting)
    session.add(conversation)
    await session.commit()
    await session.refresh(conversation)
    await session.refresh(greeting)
    return _detail_from(conversation, [greeting], [])


async def list_conversations(
    session: AsyncSession,
    *,
    user_id: UUID | None = None,
    limit: int = 20,
    offset: int = 0,
    query: str | None = None,
    stage: str | None = None,
) -> Page[ConversationSummary]:
    filters: list[ColumnElement[bool]] = []
    if user_id is not None:
        filters.append(Conversation.user_id == user_id)
    if query:
        filters.append(Conversation.title.ilike(f"%{query.strip()}%"))
    if stage:
        filters.append(Conversation.stage == stage)
    total = int(await session.scalar(select(func.count(Conversation.id)).where(*filters)) or 0)
    stmt = (
        select(Conversation)
        .where(*filters)
        .options(
            selectinload(Conversation.messages),
            selectinload(Conversation.recommendations),
            selectinload(Conversation.recipient),
        )
        .order_by(Conversation.updated_at.desc())
        .limit(limit)
        .offset(offset)
    )
    conversations = list((await session.scalars(stmt)).all())
    return Page(
        items=[_summary_from(conversation) for conversation in conversations],
        total=total,
        limit=limit,
        offset=offset,
    )


async def get_conversation(
    session: AsyncSession, conversation_id: UUID, user_id: UUID | None = None
) -> ConversationDetail:
    filters: list[ColumnElement[bool]] = [Conversation.id == conversation_id]
    if user_id is not None:
        filters.append(Conversation.user_id == user_id)
    stmt = (
        select(Conversation)
        .where(*filters)
        .options(
            selectinload(Conversation.messages),
            selectinload(Conversation.recommendations),
            selectinload(Conversation.recipient),
        )
    )
    conversation = await session.scalar(stmt)
    if conversation is None:
        raise NotFoundError("conversation not found")
    favorites: dict[UUID, UUID] = {}
    if user_id is not None and conversation.recommendations:
        favorites = await favorite_ids_for(
            session,
            user_id=user_id,
            recommendation_ids=[rec.id for rec in conversation.recommendations],
        )
    return _detail_from(
        conversation, conversation.messages, conversation.recommendations, favorites
    )


async def delete_conversation(
    session: AsyncSession, conversation_id: UUID, user_id: UUID | None = None
) -> None:
    filters: list[ColumnElement[bool]] = [Conversation.id == conversation_id]
    if user_id is not None:
        filters.append(Conversation.user_id == user_id)
    conversation = await session.scalar(select(Conversation).where(*filters))
    if conversation is None:
        raise NotFoundError("conversation not found")
    await session.delete(conversation)
    await session.commit()


async def update_conversation_title(
    session: AsyncSession, conversation_id: UUID, title: str, user_id: UUID | None = None
) -> ConversationSummary:
    cleaned = title.strip()
    if not cleaned:
        raise InvalidInputError("对话标题不能为空")
    if len(cleaned) > 200:
        raise InvalidInputError("对话标题不能超过 200 个字符")
    filters: list[ColumnElement[bool]] = [Conversation.id == conversation_id]
    if user_id is not None:
        filters.append(Conversation.user_id == user_id)
    conversation = await session.scalar(
        select(Conversation)
        .where(*filters)
        .options(
            selectinload(Conversation.messages),
            selectinload(Conversation.recommendations),
            selectinload(Conversation.recipient),
        )
    )
    if conversation is None:
        raise NotFoundError("conversation not found")
    conversation.title = cleaned
    conversation.updated_at = utcnow()
    await session.commit()
    return _summary_from(conversation)


async def _upsert_recipient(
    session: AsyncSession,
    conversation: Conversation,
    profile: ProfileData,
    fields: list[ProfileFieldData],
) -> None:
    if not profile.relation and not profile.recipient_name:
        return
    relation = next((field.value for field in fields if field.id == "relation"), None)
    name = profile.recipient_name or relation or RELATION_LABELS.get(profile.relation or "", "TA")
    recipient = None
    if conversation.recipient_id is not None:
        recipient = await session.scalar(
            select(Recipient).where(
                Recipient.id == conversation.recipient_id,
                Recipient.user_id == conversation.user_id,
            )
        )
    if recipient is None:
        recipient = Recipient(
            user_id=conversation.user_id,
            name=name,
            relation=profile.relation,
            profile=profile.to_dict(),
        )
        session.add(recipient)
        await session.flush()
    else:
        recipient.name = name
        recipient.relation = profile.relation
        recipient.profile = profile.to_dict()
        recipient.updated_at = utcnow()
    conversation.recipient_id = recipient.id


async def post_message(
    session: AsyncSession, conversation_id: UUID, content: str, user: User
) -> TurnResult:
    conversation = await session.scalar(
        select(Conversation)
        .where(Conversation.id == conversation_id, Conversation.user_id == user.id)
        .with_for_update()
    )
    if conversation is None:
        raise NotFoundError("conversation not found")

    settings = get_settings()
    runtime = await resolve_user_llm_runtime(session, settings, user)
    if runtime is None:
        raise ConfigurationError("请先在个人中心配置可用的模型")

    previous_fields = _fields_from_conversation(conversation)
    previous_profile = ProfileData.from_dict(conversation.profile)
    previous_title = _brief_title(previous_profile, previous_fields)

    profile = ProfileData.from_dict(conversation.profile)
    profile = reconcile_profile(profile, previous_fields)
    was_ready = conversation.stage == "ready" or (
        conversation.stage == "interview" and not missing_labels(profile)
    )
    extraction = extract_profile(content, profile, conversation.profile_fields)
    profile = extraction.profile
    fields = merge_profile_fields(conversation.profile_fields, extraction.fields)

    llm_client = build_client_for_runtime(runtime)
    llm_extract_model = runtime.extract_model
    llm_extracted = await extract_profile_with_llm(
        llm_client,
        text=content,
        profile=profile,
        fields=fields,
        model=llm_extract_model,
    )
    if llm_extracted is not None:
        profile, fields = llm_extracted

    profile = reconcile_profile(profile, fields)
    missing = missing_labels(profile)
    if missing:
        stage: SessionStage = "interview"
        question = next_question(profile, conversation.follow_up_count)
        assistant_content = question or f"还差：{'、'.join(missing)}，简单说说就可以。"
        suggestions = suggestions_for(profile, missing)
        follow_up_count = conversation.follow_up_count + 1
        generated = await interview_with_llm(
            llm_client,
            profile=profile,
            missing=missing,
            follow_up_count=follow_up_count,
            model=llm_extract_model,
        )
        if generated is not None:
            assistant_content, suggestions = generated
    else:
        stage = "ready"
        assistant_content = "信息差不多了。要我按这些条件，联网搜礼物方向，并给一份送礼策略吗？"
        suggestions = [CONFIRM_SUGGESTION]
        follow_up_count = conversation.follow_up_count
        # Conditions changed after a report: the old report is stale until the user confirms again.
        await session.execute(
            delete(Recommendation).where(Recommendation.conversation_id == conversation_id)
        )
        conversation.coach = {}

    auto_generate = stage == "ready" and was_ready and _is_confirmation(content)
    if auto_generate:
        assistant_content = "好，这就按这些条件去联网搜礼物方向，并整理送礼策略。"
        suggestions = []

    now = utcnow()
    user_message = Message(
        conversation_id=conversation_id, role="user", content=content, created_at=now
    )
    assistant_message = Message(
        conversation_id=conversation_id,
        role="agent",
        content=assistant_content,
        created_at=now + timedelta(microseconds=1),
    )
    session.add_all([user_message, assistant_message])
    await session.flush()

    conversation.profile = profile.to_dict()
    conversation.profile_fields = [field.to_dict() for field in fields]
    conversation.missing = missing if stage == "interview" else []
    conversation.suggestions = suggestions
    conversation.stage = stage
    conversation.follow_up_count = follow_up_count
    # Keep a user-chosen title; only auto-update the default or previous auto title.
    if conversation.title in {"新对话", previous_title}:
        conversation.title = _brief_title(profile, fields)
    conversation.updated_at = now
    await _upsert_recipient(session, conversation, profile, fields)
    await session.commit()

    brief = _build_brief(profile, fields, [], stage, missing if stage == "interview" else [])
    return TurnResult(
        user_message=_message_out(user_message),
        assistant_message=_message_out(assistant_message),
        pre_brief=brief,
        brief=brief,
        suggestions=suggestions,
        recommendations=[],
        auto_generate=auto_generate,
    )


@dataclass
class GenerationResult:
    assistant_message: ChatMessageOut
    brief: GiftBriefOut
    recommendations: list[RecommendationOut]


def _draft_to_model(
    draft: RecommendationDraft, conversation_id: UUID, position: int
) -> Recommendation:
    return Recommendation(
        conversation_id=conversation_id,
        gift_id=draft.gift_id,
        position=position,
        gift_name=draft.name,
        category=draft.category,
        price=draft.price,
        match_score=draft.match_score,
        reason=draft.reason,
        caution=draft.caution,
        evidence=draft.evidence,
        tags=draft.tags,
        source_title=draft.source_title,
        source_url=draft.source_url,
        source_snippet=draft.source_snippet,
    )


async def generate_recommendations(
    session: AsyncSession,
    conversation_id: UUID,
    user: User,
    on_progress: Callable[[str, str, str | None], None] | None = None,
) -> GenerationResult:
    conversation = await session.scalar(
        select(Conversation)
        .where(Conversation.id == conversation_id, Conversation.user_id == user.id)
        .with_for_update()
    )
    if conversation is None:
        raise NotFoundError("conversation not found")

    settings = get_settings()
    runtime = await resolve_user_llm_runtime(session, settings, user)
    if runtime is None:
        raise ConfigurationError("请先在个人中心配置可用的模型")
    search_runtime = await resolve_user_search_runtime(session, settings, user)
    if search_runtime is None:
        raise ConfigurationError("请先在个人中心配置可用的搜索")

    profile = ProfileData.from_dict(conversation.profile)
    fields = _fields_from_conversation(conversation)
    user_texts = list(
        await session.scalars(
            select(Message.content)
            .where(Message.conversation_id == conversation_id, Message.role == "user")
            .order_by(Message.created_at)
        )
    )
    fields = repair_field_quotes(fields, user_texts)
    conversation.profile_fields = [field.to_dict() for field in fields]
    profile = reconcile_profile(profile, fields)
    conversation.profile = profile.to_dict()
    missing = missing_labels(profile)
    if missing:
        raise InvalidInputError(f"信息还不够：{'、'.join(missing)}")

    client = build_client_for_runtime(runtime)

    def report(step: str, state: str, detail: str | None = None) -> None:
        if on_progress is not None:
            on_progress(step, state, detail)

    report("understand", "done", f"已整理 {len(fields)} 条线索，准备联网搜索真实来源")
    report("search", "running", "正在联网搜索真实来源…")
    results = await gather_search_results(
        build_search_queries(profile),
        runtime=search_runtime,
        on_progress=on_progress,
    )
    report("search", "done", f"已找到 {len(results)} 条参考来源")
    report("compose", "running", "正在撰写送礼教练策略与礼物方向…")
    outcome: WebCoachResult | None = await generate_web_coach(
        client,
        profile=profile,
        fields=fields,
        results=results,
        user_texts=user_texts,
        on_progress=on_progress,
    )
    if outcome is None:
        raise InvalidInputError("模型返回的推荐格式不合规，请再点一次生成")
    report("compose", "done", "教练策略与礼物方向已写好")
    report("verify", "running", "正在核对预算、禁忌、原话，并抓取来源页核验名称与价格…")
    drafts = await verify_drafts(outcome.drafts)

    now = utcnow()
    await session.execute(
        delete(Recommendation).where(Recommendation.conversation_id == conversation_id)
    )
    models = [
        _draft_to_model(draft, conversation_id, position) for position, draft in enumerate(drafts)
    ]
    session.add_all(models)
    assistant_message = Message(
        conversation_id=conversation_id, role="agent", content=outcome.reply, created_at=now
    )
    session.add(assistant_message)

    conversation.stage = "done"
    conversation.coach = outcome.coach.model_dump()
    conversation.suggestions = []
    conversation.missing = []
    conversation.updated_at = now
    await session.flush()
    recs = [_recommendation_out(model) for model in models]
    assistant_out = _message_out(assistant_message)
    await session.commit()
    report("verify", "done", f"已校验 {len(drafts)} 条推荐的预算、禁忌与原话，并完成来源页核验")

    brief = _build_brief(profile, fields, recs, "done", [], coach=outcome.coach)
    return GenerationResult(
        assistant_message=assistant_out,
        brief=brief,
        recommendations=recs,
    )
