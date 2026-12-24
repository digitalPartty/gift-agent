import asyncio
import json
import logging
from collections.abc import AsyncIterator
from typing import Any

from fastapi import Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import User
from app.integrations.web_search import WebSearchError
from app.schemas.chat import DoneEvent, ErrorEvent, ProgressEvent, StageEvent, TokenEvent
from app.services import conversation as conversation_service
from app.services.conversation import TurnResult
from app.services.errors import ConfigurationError, InvalidInputError, NotFoundError

logger = logging.getLogger(__name__)


def sse_event(event: str, data: Any) -> str:
    payload = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    return f"event: {event}\ndata: {payload}\n\n"


def split_text_chunks(text: str) -> list[str]:
    return list(text)


async def stream_turn(
    request: Request, result: TurnResult, delay_seconds: float
) -> AsyncIterator[str]:
    try:
        stage_event = StageEvent(stage=result.pre_brief.stage, brief=result.pre_brief)
        yield sse_event(
            "stage",
            stage_event.model_dump(mode="json"),
        )
        chunks = split_text_chunks(result.assistant_message.content)
        for chunk in chunks:
            if await request.is_disconnected():
                return
            yield sse_event(
                "token",
                TokenEvent(message_id=result.assistant_message.id, delta=chunk).model_dump(
                    mode="json"
                ),
            )
            if delay_seconds > 0:
                await asyncio.sleep(delay_seconds)
        for recommendation in result.recommendations:
            if await request.is_disconnected():
                return
            yield sse_event("recommendation", recommendation.model_dump(mode="json"))
        yield sse_event(
            "done",
            DoneEvent(
                message=result.assistant_message,
                brief=result.brief,
                suggestions=result.suggestions,
                auto_generate=result.auto_generate,
            ).model_dump(mode="json"),
        )
    except Exception:
        logger.exception("failed while streaming conversation turn")
        yield sse_event(
            "error", ErrorEvent(detail="生成回复时出了点问题，请稍后重试。").model_dump(mode="json")
        )


async def stream_generation(
    request: Request, session: AsyncSession, conversation_id: Any, user: User
) -> AsyncIterator[str]:
    """SSE for the explicit "生成礼物推荐" step: web search + coach + recommendations."""
    try:
        detail = await conversation_service.get_conversation(
            session, conversation_id, user_id=user.id
        )
        pre_brief = detail.brief.model_copy(
            update={"stage": "generating", "progress": "正在联网搜索并整理送礼策略…"}
        )
        yield sse_event(
            "stage",
            StageEvent(stage="generating", brief=pre_brief).model_dump(mode="json"),
        )
        queue: asyncio.Queue[ProgressEvent] = asyncio.Queue()

        def on_progress(step: str, state: str, detail: str | None = None) -> None:
            queue.put_nowait(ProgressEvent(step=step, state=state, detail=detail))

        task = asyncio.create_task(
            conversation_service.generate_recommendations(
                session, conversation_id, user, on_progress=on_progress
            )
        )
        try:
            while True:
                try:
                    progress_event = await asyncio.wait_for(queue.get(), timeout=0.2)
                except TimeoutError:
                    if task.done():
                        break
                    if await request.is_disconnected():
                        task.cancel()
                        return
                    continue
                yield sse_event("progress", progress_event.model_dump(mode="json"))
            result = await task
        finally:
            if not task.done():
                task.cancel()
        for recommendation in result.recommendations:
            if await request.is_disconnected():
                return
            yield sse_event("recommendation", recommendation.model_dump(mode="json"))
        yield sse_event(
            "done",
            DoneEvent(
                message=result.assistant_message,
                brief=result.brief,
                suggestions=[],
            ).model_dump(mode="json"),
        )
    except (ConfigurationError, InvalidInputError, WebSearchError, NotFoundError) as exc:
        yield sse_event("error", ErrorEvent(detail=str(exc)).model_dump(mode="json"))
    except Exception:
        logger.exception("failed while generating recommendations")
        yield sse_event(
            "error",
            ErrorEvent(detail="联网搜索或生成推荐时出了点问题，请稍后重试。").model_dump(
                mode="json"
            ),
        )
