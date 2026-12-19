from datetime import datetime
from uuid import UUID

from pydantic import BaseModel

from app.schemas.chat import ConversationSummary


class GiftUsage(BaseModel):
    gift_id: UUID | None = None
    name: str
    count: int


class AdminRecommendationOut(BaseModel):
    id: UUID
    conversation_id: UUID
    conversation_title: str
    gift_id: UUID | None = None
    name: str
    category: str
    price: int
    match_score: float
    reason: str
    caution: str
    source_title: str | None = None
    source_url: str | None = None
    created_at: datetime


class AdminStats(BaseModel):
    total_gifts: int
    active_gifts: int
    total_conversations: int
    total_messages: int
    total_recommendations: int
    total_recipients: int
    top_gifts: list[GiftUsage]
    recent_conversations: list[ConversationSummary]
