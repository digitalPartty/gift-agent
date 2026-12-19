from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Conversation, Gift, Message, Recipient, Recommendation
from app.schemas.admin import AdminRecommendationOut, AdminStats, GiftUsage
from app.schemas.common import Page
from app.services.conversation import list_conversations


async def get_admin_stats(session: AsyncSession) -> AdminStats:
    total_gifts = int(await session.scalar(select(func.count(Gift.id))) or 0)
    active_gifts = int(
        await session.scalar(select(func.count(Gift.id)).where(Gift.is_active.is_(True))) or 0
    )
    total_conversations = int(await session.scalar(select(func.count(Conversation.id))) or 0)
    total_messages = int(await session.scalar(select(func.count(Message.id))) or 0)
    total_recommendations = int(await session.scalar(select(func.count(Recommendation.id))) or 0)
    total_recipients = int(await session.scalar(select(func.count(Recipient.id))) or 0)

    display_name = func.coalesce(Gift.name, Recommendation.gift_name)
    top_rows = (
        await session.execute(
            select(
                Recommendation.gift_id,
                display_name.label("display_name"),
                func.count(Recommendation.id).label("usage_count"),
            )
            .outerjoin(Gift, Gift.id == Recommendation.gift_id)
            .group_by(Recommendation.gift_id, display_name)
            .order_by(func.count(Recommendation.id).desc(), display_name)
            .limit(5)
        )
    ).all()
    top_gifts = [
        GiftUsage(gift_id=row.gift_id, name=row.display_name, count=int(row.usage_count))
        for row in top_rows
    ]
    recent = await list_conversations(session, limit=5, offset=0)
    return AdminStats(
        total_gifts=total_gifts,
        active_gifts=active_gifts,
        total_conversations=total_conversations,
        total_messages=total_messages,
        total_recommendations=total_recommendations,
        total_recipients=total_recipients,
        top_gifts=top_gifts,
        recent_conversations=recent.items,
    )


async def list_recommendations(
    session: AsyncSession,
    *,
    limit: int = 20,
    offset: int = 0,
    query: str | None = None,
) -> Page[AdminRecommendationOut]:
    base_stmt = select(
        Recommendation,
        Conversation.title.label("conversation_title"),
    ).join(Conversation, Conversation.id == Recommendation.conversation_id)
    count_stmt = select(func.count(Recommendation.id)).join(
        Conversation, Conversation.id == Recommendation.conversation_id
    )
    if query and query.strip():
        pattern = f"%{query.strip()}%"
        condition = or_(
            Recommendation.gift_name.ilike(pattern),
            Recommendation.category.ilike(pattern),
            Conversation.title.ilike(pattern),
        )
        base_stmt = base_stmt.where(condition)
        count_stmt = count_stmt.where(condition)

    total = int(await session.scalar(count_stmt) or 0)
    rows = (
        await session.execute(
            base_stmt.order_by(Recommendation.created_at.desc()).limit(limit).offset(offset)
        )
    ).all()
    items = [
        AdminRecommendationOut(
            id=rec.id,
            conversation_id=rec.conversation_id,
            conversation_title=conv_title,
            gift_id=rec.gift_id,
            name=rec.gift_name,
            category=rec.category,
            price=rec.price,
            match_score=rec.match_score,
            reason=rec.reason,
            caution=rec.caution,
            source_title=rec.source_title,
            source_url=rec.source_url,
            created_at=rec.created_at,
        )
        for rec, conv_title in rows
    ]
    return Page(items=items, total=total, limit=limit, offset=offset)
