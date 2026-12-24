from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel

from app.schemas.common import ORMModel

FavoriteTargetType = Literal["recommendation", "gift"]


class FavoriteCreate(BaseModel):
    target_type: FavoriteTargetType
    target_id: UUID


class FavoriteOut(ORMModel):
    id: UUID
    target_type: str
    target_id: UUID
    snapshot: dict[str, Any]
    created_at: datetime
