from __future__ import annotations

from typing import Any, Literal
from uuid import UUID

from pydantic import Field

from src.assistant.chatbot.models import ChatMessageIntent, ChatMessageRole
from src.pipeline.jira.models import JiraTicketStatus
from src.schemas import CamelModel, UtcDatetime

Topic = Literal["tickets", "test_cases", "reviews", "budget"]


class Question(CamelModel):
    """What the model says that a message is about."""

    intent: ChatMessageIntent = ChatMessageIntent.GENERAL
    ticket_keys: list[str] = []
    search: str | None = None
    status: JiraTicketStatus | None = None
    topics: list[Topic] = []


class CreateSessionRequest(CamelModel):
    title: str | None = Field(default=None, max_length=255)


class SendMessageRequest(CamelModel):
    message: str = Field(min_length=1, max_length=4000)


class FeedbackRequest(CamelModel):
    rating: Literal["positive", "negative"]
    comment: str | None = None


class SessionResponse(CamelModel):
    id: UUID
    user_id: UUID
    title: str
    is_active: bool
    context_metadata: dict[str, Any] | None
    tenant_id: UUID
    created_at: UtcDatetime
    updated_at: UtcDatetime


class MessageResponse(CamelModel):
    id: UUID
    session_id: UUID
    role: ChatMessageRole
    content: str
    intent: ChatMessageIntent | None
    tool_calls: dict[str, Any] | list[Any] | None
    tool_results: dict[str, Any] | list[Any] | None
    provenance: dict[str, Any] | None
    tokens_used: int
    feedback_rating: str | None
    feedback_comment: str | None
    feedback_given_at: UtcDatetime | None
    langfuse_trace_id: str | None
    created_at: UtcDatetime
