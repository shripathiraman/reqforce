from __future__ import annotations

from collections.abc import Sequence
from typing import Annotated

from fastapi import APIRouter, Depends, status

from src.assistant.chatbot import service
from src.assistant.chatbot.dependencies import own_message, own_session
from src.assistant.chatbot.lookup import Reader
from src.assistant.chatbot.models import ChatMessage, ChatSession
from src.assistant.chatbot.schemas import (
    CreateSessionRequest,
    FeedbackRequest,
    MessageResponse,
    SendMessageRequest,
    SessionResponse,
)
from src.dependencies import Db, User
from src.pipeline.jira.dependencies import TicketFilter
from src.platform.llm.dependencies import Llm

router = APIRouter(prefix="/chatbot", tags=["chatbot"])


@router.post("/sessions", status_code=status.HTTP_201_CREATED, response_model=SessionResponse)
async def create_session(dto: CreateSessionRequest, user: User, db: Db) -> ChatSession:
    return await service.create_session(db, user, dto.title)


@router.get("/sessions", response_model=list[SessionResponse])
async def list_sessions(user: User, db: Db) -> Sequence[ChatSession]:
    return await service.list_sessions(db, user.user_id)


@router.get("/sessions/{session_id}", response_model=SessionResponse)
async def get_session(session: Annotated[ChatSession, Depends(own_session)]) -> ChatSession:
    return session


@router.get("/sessions/{session_id}/messages", response_model=list[MessageResponse])
async def list_messages(
    session: Annotated[ChatSession, Depends(own_session)], db: Db
) -> Sequence[ChatMessage]:
    return await service.list_messages(db, session.id)


@router.post(
    "/sessions/{session_id}/messages",
    status_code=status.HTTP_201_CREATED,
    response_model=MessageResponse,
)
async def send_message(
    dto: SendMessageRequest,
    session: Annotated[ChatSession, Depends(own_session)],
    user: User,
    visible: TicketFilter,
    llm: Llm,
    db: Db,
) -> ChatMessage:
    """Returns the assistant's reply."""
    return await service.send_message(db, llm, session, dto.message, Reader(user, visible))


@router.delete("/sessions/{session_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_session(session: Annotated[ChatSession, Depends(own_session)], db: Db) -> None:
    await service.delete_session(db, session)


@router.patch("/messages/{message_id}/feedback", response_model=MessageResponse)
async def submit_feedback(
    dto: FeedbackRequest, message: Annotated[ChatMessage, Depends(own_message)], db: Db
) -> ChatMessage:
    return await service.save_feedback(db, message, dto.rating, dto.comment)
