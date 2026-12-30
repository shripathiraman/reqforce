"""The chat sessions and messages that the signed-in user owns."""

from __future__ import annotations

from uuid import UUID

from sqlalchemy import select

from src.assistant.chatbot.models import ChatMessage, ChatSession
from src.dependencies import Db, User
from src.exceptions import NotFoundError


async def own_session(session_id: UUID, user: User, db: Db) -> ChatSession:
    session = await db.get(ChatSession, session_id)
    if session is None or not session.is_active or session.user_id != user.user_id:
        raise NotFoundError("Chat session not found")
    return session


async def own_message(message_id: UUID, user: User, db: Db) -> ChatMessage:
    message = (
        await db.execute(
            select(ChatMessage)
            .join(ChatSession, ChatSession.id == ChatMessage.session_id)
            .where(ChatMessage.id == message_id, ChatSession.user_id == user.user_id)
        )
    ).scalar_one_or_none()
    if message is None:
        raise NotFoundError("Chat message not found")
    return message
