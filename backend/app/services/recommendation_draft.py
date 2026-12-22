from dataclasses import dataclass
from typing import Any
from uuid import UUID


@dataclass(frozen=True)
class RecommendationDraft:
    """Normalized recommendation produced by the web-coach flow."""

    gift_id: UUID
    name: str
    category: str
    price: int
    match_score: float
    reason: str
    evidence: dict[str, Any]
    caution: str
    tags: list[str]
    source_title: str | None = None
    source_url: str | None = None
    source_snippet: str | None = None
