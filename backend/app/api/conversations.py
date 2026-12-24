from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request, Response, status
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.api.sse import stream_generation, stream_turn
from app.core.config import get_settings
from app.db.models import User
from app.db.session import get_session
from app.schemas.chat import (
    ConversationCreate,
    ConversationDetail,
    ConversationSummary,
    ConversationUpdate,
    MessageCreate,
)
from app.schemas.common import Page
from app.services import conversation as conversation_service

router = APIRouter(prefix="/api/conversations", tags=["conversations"])

SSE_HEADERS = {
    "Cache-Control": "no-cache, no-transform",
    "Connection": "keep-alive",
    "X-Accel-Buffering": "no",
}


@router.post("", response_model=ConversationDetail, status_code=status.HTTP_201_CREATED)
async def create_conversation(
    payload: ConversationCreate | None = None,
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
) -> ConversationDetail:
    return await conversation_service.create_conversation(
        session,
        user.id,
        title=payload.title if payload else None,
        recipient_id=payload.recipient_id if payload else None,
    )


@router.get("", response_model=Page[ConversationSummary])
async def list_conversations(
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
    q: str | None = None,
    stage: str | None = None,
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
) -> Page[ConversationSummary]:
    return await conversation_service.list_conversations(
        session, user_id=user.id, limit=limit, offset=offset, query=q, stage=stage
    )


@router.get("/{conversation_id}", response_model=ConversationDetail)
async def get_conversation(
    conversation_id: UUID,
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
) -> ConversationDetail:
    return await conversation_service.get_conversation(session, conversation_id, user_id=user.id)


@router.patch("/{conversation_id}", response_model=ConversationSummary)
async def update_conversation(
    conversation_id: UUID,
    payload: ConversationUpdate,
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
) -> ConversationSummary:
    return await conversation_service.update_conversation_title(
        session, conversation_id, payload.title, user_id=user.id
    )


@router.delete("/{conversation_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_conversation(
    conversation_id: UUID,
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
) -> Response:
    await conversation_service.delete_conversation(session, conversation_id, user_id=user.id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{conversation_id}/messages", response_class=StreamingResponse)
async def post_message(
    conversation_id: UUID,
    payload: MessageCreate,
    request: Request,
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
) -> StreamingResponse:
    result = await conversation_service.post_message(
        session, conversation_id, payload.content.strip(), user
    )
    settings = get_settings()
    return StreamingResponse(
        stream_turn(request, result, settings.sse_token_delay_seconds),
        media_type="text/event-stream",
        headers=SSE_HEADERS,
    )


@router.post("/{conversation_id}/recommendations", response_class=StreamingResponse)
async def generate_recommendations(
    conversation_id: UUID,
    request: Request,
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
) -> StreamingResponse:
    # Surface ownership failures as an HTTP 404 before the SSE stream starts.
    await conversation_service.get_conversation(session, conversation_id, user_id=user.id)
    return StreamingResponse(
        stream_generation(request, session, conversation_id, user),
        media_type="text/event-stream",
        headers=SSE_HEADERS,
    )
