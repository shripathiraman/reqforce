from __future__ import annotations

from collections.abc import Sequence
from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.concurrency import run_in_threadpool

from src.assistant.chatbot.answering import answer
from src.assistant.chatbot.lookup import Reader
from src.assistant.chatbot.models import ChatMessage, ChatMessageRole, ChatSession
from src.identity.security import CurrentUser
from src.langfuse_client import record_trace_score
from src.platform.llm.service import LlmService

NEW_SESSION_TITLE = "New Chat"
TITLE_LENGTH = 100
FEEDBACK_SCORE = "user-feedback"


async def create_session(db: AsyncSession, user: CurrentUser, title: str | None) -> ChatSession:
    session = ChatSession(
        user_id=user.user_id,
        title=title or NEW_SESSION_TITLE,
        is_active=True,
        tenant_id=UUID(user.tenant_id),
    )
    db.add(session)
    await db.commit()
    await db.refresh(session)
    return session


async def list_sessions(db: AsyncSession, user_id: UUID) -> Sequence[ChatSession]:
    return (
        await db.scalars(
            select(ChatSession)
            .where(ChatSession.user_id == user_id, ChatSession.is_active)
            .order_by(ChatSession.updated_at.desc())
        )
    ).all()


async def list_messages(db: AsyncSession, session_id: UUID) -> Sequence[ChatMessage]:
    return (
        await db.scalars(
            select(ChatMessage)
            .where(ChatMessage.session_id == session_id)
            .order_by(ChatMessage.created_at)
        )
    ).all()


async def send_message(
    db: AsyncSession, llm: LlmService, session: ChatSession, text: str, reader: Reader
) -> ChatMessage:
    """Save the user's message, then the reply. Returns the reply."""
    # First, so that a message nobody can answer is not saved
    await llm.require_key(reader.user.user_id)
    history = await list_messages(db, session.id)
    if session.title == NEW_SESSION_TITLE:
        session.title = text[:TITLE_LENGTH]
    session.updated_at = func.now()
    await _save(db, session, ChatMessage(role=ChatMessageRole.USER, content=text))
    found = await answer(db, llm, reader, session.id, history, text)
    return await _save(
        db,
        session,
        ChatMessage(
            role=ChatMessageRole.ASSISTANT,
            content=found.text,
            intent=found.question.intent,
            tool_calls=[
                {"toolName": lookup.tool, "parameters": lookup.parameters}
                for lookup in found.lookups
            ],
            tool_results=[lookup.result for lookup in found.lookups],
            provenance=found.provenance.model_dump(mode="json", by_alias=True),
            tokens_used=sum(r.input_tokens + r.output_tokens for r in found.results),
            langfuse_trace_id=found.results[-1].trace_id,
        ),
    )


async def _save(db: AsyncSession, session: ChatSession, message: ChatMessage) -> ChatMessage:
    message.session_id = session.id
    message.tenant_id = session.tenant_id
    db.add(message)
    # One transaction per message, because its start time is what orders the conversation
    await db.commit()
    await db.refresh(message)
    return message


async def delete_session(db: AsyncSession, session: ChatSession) -> None:
    session.is_active = False
    await db.commit()


async def save_feedback(
    db: AsyncSession, message: ChatMessage, rating: str, comment: str | None
) -> ChatMessage:
    message.feedback_rating = rating
    message.feedback_comment = comment
    message.feedback_given_at = datetime.now(UTC)
    await db.commit()
    await db.refresh(message)
    if message.langfuse_trace_id:
        await run_in_threadpool(
            record_trace_score,
            message.langfuse_trace_id,
            FEEDBACK_SCORE,
            1 if rating == "positive" else 0,
            comment=comment,
        )
    return message
