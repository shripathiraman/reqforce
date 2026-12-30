from __future__ import annotations

from collections.abc import Sequence
from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.assistant.chatbot.models import ChatMessage, ChatMessageRole, ChatSession
from src.identity.security import CurrentUser

NEW_SESSION_TITLE = "New Chat"
TITLE_LENGTH = 100
# Stub: no LLM is called yet
NO_AI_REPLY = "Your message is saved, but AI replies are not available yet."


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


async def send_message(db: AsyncSession, session: ChatSession, text: str) -> ChatMessage:
    """Save the user's message, then the reply. Returns the reply."""
    if session.title == NEW_SESSION_TITLE:
        session.title = text[:TITLE_LENGTH]
    await _add_message(db, session, ChatMessageRole.USER, text)
    return await _add_message(db, session, ChatMessageRole.ASSISTANT, NO_AI_REPLY)


async def _add_message(
    db: AsyncSession, session: ChatSession, role: ChatMessageRole, content: str
) -> ChatMessage:
    message = ChatMessage(
        session_id=session.id, role=role, content=content, tenant_id=session.tenant_id
    )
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
    return message
