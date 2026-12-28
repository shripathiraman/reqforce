from __future__ import annotations

from datetime import UTC, datetime
from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends, Response, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.assistant.chatbot.models import (
    ChatMessage,
    ChatMessageIntent,
    ChatMessageRole,
    ChatSession,
)
from src.database import get_db
from src.exceptions import NotFoundError
from src.identity.security import CurrentUser, get_current_user

router = APIRouter(prefix="/chatbot", tags=["chatbot"])


class CreateSessionRequest(BaseModel):
    title: str | None = "New Chat"


class SendMessageRequest(BaseModel):
    content: str = Field(min_length=1)
    intent: ChatMessageIntent | None = None


class MessageFeedbackRequest(BaseModel):
    rating: str = Field(min_length=1, max_length=20)
    comment: str | None = None


def _ser_session(s: ChatSession) -> dict[str, Any]:
    return {
        "id": str(s.id),
        "userId": str(s.user_id),
        "title": s.title,
        "isActive": bool(s.is_active),
        "contextMetadata": s.context_metadata,
        "tenantId": str(s.tenant_id),
        "createdAt": s.created_at.isoformat() if s.created_at else None,
        "updatedAt": s.updated_at.isoformat() if s.updated_at else None,
    }


def _ser_msg(m: ChatMessage) -> dict[str, Any]:
    return {
        "id": str(m.id),
        "sessionId": str(m.session_id),
        "role": m.role.value if hasattr(m.role, "value") else str(m.role),
        "content": m.content,
        "intent": m.intent.value if m.intent and hasattr(m.intent, "value") else m.intent,
        "toolCalls": m.tool_calls,
        "toolResults": m.tool_results,
        "tokensUsed": m.tokens_used,
        "feedbackRating": m.feedback_rating,
        "feedbackComment": m.feedback_comment,
        "feedbackGivenAt": m.feedback_given_at.isoformat() if m.feedback_given_at else None,
        "langfuseTraceId": m.langfuse_trace_id,
        "createdAt": m.created_at.isoformat() if m.created_at else None,
    }


@router.post("/sessions", status_code=status.HTTP_201_CREATED)
async def create_session(
    dto: CreateSessionRequest,
    user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    session = ChatSession(
        user_id=user.user_id,
        title=dto.title or "New Chat",
        is_active=True,
        tenant_id=UUID(user.tenant_id),
    )
    db.add(session)
    await db.commit()
    await db.refresh(session)
    return _ser_session(session)


@router.get("/sessions")
async def list_sessions(
    user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    rows = (
        (
            await db.execute(
                select(ChatSession)
                .where(ChatSession.user_id == user.user_id)
                .order_by(ChatSession.updated_at.desc())
            )
        )
        .scalars()
        .all()
    )
    return [_ser_session(s) for s in rows]


@router.get("/sessions/{session_id}")
async def get_session(
    session_id: UUID,
    user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    s = await db.get(ChatSession, session_id)
    if s is None or s.user_id != user.user_id:
        raise NotFoundError("Chat session not found")
    return _ser_session(s)


@router.get("/sessions/{session_id}/messages")
async def list_messages(
    session_id: UUID,
    user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    s = await db.get(ChatSession, session_id)
    if s is None or s.user_id != user.user_id:
        raise NotFoundError("Chat session not found")
    rows = (
        (
            await db.execute(
                select(ChatMessage)
                .where(ChatMessage.session_id == session_id)
                .order_by(ChatMessage.created_at.asc())
            )
        )
        .scalars()
        .all()
    )
    return [_ser_msg(m) for m in rows]


@router.post("/sessions/{session_id}/messages", status_code=status.HTTP_201_CREATED)
async def send_message(
    session_id: UUID,
    dto: SendMessageRequest,
    user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    s = await db.get(ChatSession, session_id)
    if s is None or s.user_id != user.user_id:
        raise NotFoundError("Chat session not found")
    user_msg = ChatMessage(
        session_id=session_id,
        role=ChatMessageRole.USER,
        content=dto.content,
        intent=dto.intent or ChatMessageIntent.GENERAL,
        tenant_id=UUID(user.tenant_id),
    )
    db.add(user_msg)
    assistant_msg = ChatMessage(
        session_id=session_id,
        role=ChatMessageRole.ASSISTANT,
        content="Received your message. Configure an LLM provider in Settings → LLM Orchestration to enable live AI replies.",
        intent=dto.intent or ChatMessageIntent.GENERAL,
        tenant_id=UUID(user.tenant_id),
    )
    db.add(assistant_msg)
    await db.commit()
    await db.refresh(user_msg)
    await db.refresh(assistant_msg)
    return {"userMessage": _ser_msg(user_msg), "assistantMessage": _ser_msg(assistant_msg)}


@router.delete("/sessions/{session_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_session(
    session_id: UUID,
    user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Response:
    s = await db.get(ChatSession, session_id)
    if s is None or s.user_id != user.user_id:
        raise NotFoundError("Chat session not found")
    await db.delete(s)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.patch("/messages/{message_id}/feedback")
async def submit_feedback(
    message_id: UUID,
    dto: MessageFeedbackRequest,
    _user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    msg = await db.get(ChatMessage, message_id)
    if msg is None:
        raise NotFoundError("Chat message not found")
    msg.feedback_rating = dto.rating
    msg.feedback_comment = dto.comment
    msg.feedback_given_at = datetime.now(UTC)
    await db.commit()
    await db.refresh(msg)
    return _ser_msg(msg)
