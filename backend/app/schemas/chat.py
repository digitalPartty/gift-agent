from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field, field_validator

SessionStage = Literal["empty", "interview", "ready", "generating", "done"]
ChatRole = Literal["agent", "user"]


class ProfileFieldOut(BaseModel):
    id: str
    label: str
    value: str
    quote: str


class EvidenceOut(BaseModel):
    phrase: str
    source_id: str


class RecommendationSourceOut(BaseModel):
    title: str
    url: str
    snippet: str = ""


class RecommendationVerificationOut(BaseModel):
    source_verified: bool = False
    price_verified: bool = False
    in_stock: bool | None = None
    note: str = ""


class CoachOut(BaseModel):
    relationship_read: str = ""
    what_you_gain: str = ""
    how_to_give: str = ""
    script: str = ""
    if_not_met: str = ""
    boundaries: str = ""


class RecommendationOut(BaseModel):
    id: UUID
    favorite_id: UUID | None = None
    gift_id: UUID
    name: str
    category: str
    price: int
    match_score: float
    reason: str
    evidence: EvidenceOut
    caution: str
    tags: list[str]
    source: RecommendationSourceOut | None = None
    verification: RecommendationVerificationOut | None = None


class GiftBriefOut(BaseModel):
    title: str
    recipient: str
    meta: list[str]
    fields: list[ProfileFieldOut]
    missing: list[str]
    recommendations: list[RecommendationOut]
    stage: SessionStage
    progress: str | None = None
    coach: CoachOut | None = None


class ChatMessageOut(BaseModel):
    id: UUID
    role: ChatRole
    content: str
    created_at: datetime


class ConversationSummary(BaseModel):
    id: UUID
    thread_id: str
    title: str
    stage: SessionStage
    recipient_name: str | None = None
    message_count: int = 0
    recommendation_count: int = 0
    created_at: datetime
    updated_at: datetime


class ConversationDetail(BaseModel):
    id: UUID
    thread_id: str
    title: str
    stage: SessionStage
    messages: list[ChatMessageOut]
    brief: GiftBriefOut
    suggestions: list[str]
    recipient_id: UUID | None = None
    created_at: datetime
    updated_at: datetime


class ConversationCreate(BaseModel):
    title: str | None = Field(default=None, max_length=200)
    recipient_id: UUID | None = None


class ConversationUpdate(BaseModel):
    title: str = Field(min_length=1, max_length=200)

    @field_validator("title")
    @classmethod
    def strip_title(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("标题不能为空")
        return cleaned


class MessageCreate(BaseModel):
    content: str = Field(min_length=1, max_length=4000)


class StageEvent(BaseModel):
    stage: SessionStage
    brief: GiftBriefOut


class TokenEvent(BaseModel):
    message_id: UUID
    delta: str


class DoneEvent(BaseModel):
    message: ChatMessageOut
    brief: GiftBriefOut
    suggestions: list[str]
    auto_generate: bool = False


class ErrorEvent(BaseModel):
    detail: str


class ProgressEvent(BaseModel):
    step: str
    state: Literal["running", "done"]
    detail: str | None = None
