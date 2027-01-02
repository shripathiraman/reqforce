from __future__ import annotations

import enum
from datetime import datetime
from decimal import Decimal
from uuid import UUID

from sqlalchemy import Boolean, DateTime, Enum, ForeignKey, Integer, Numeric, String, text
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.sql import func

from src.database import Base


class TokenUsageProvider(str, enum.Enum):
    OPENAI = "openai"
    GROQ = "groq"
    TESTLEAF = "testleaf"
    GEMINI = "gemini"
    ANTHROPIC = "anthropic"


class TokenUsageActionType(str, enum.Enum):
    PARSING = "parsing"
    GENERATION = "generation"
    TEST_CASE_EVALUATION = "test_case_evaluation"
    COVERAGE_ANALYSIS = "coverage_analysis"
    CHATBOT_QUERY = "chatbot_query"
    CHATBOT_ACTION = "chatbot_action"
    CHATBOT_JIRA = "chatbot_jira"
    REQUIREMENT_SCORING = "requirement_scoring"


class TokenUsageStatus(str, enum.Enum):
    SUCCESS = "success"
    FAILED = "failed"
    TIMEOUT = "timeout"


class TokenUsageRelatedEntityType(str, enum.Enum):
    TICKET = "ticket"
    TEST_CASE = "test_case"
    CHAT_SESSION = "chat_session"


class TokenUsage(Base):
    __tablename__ = "token_usage"

    id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), primary_key=True, server_default=text("uuid_generate_v4()")
    )
    user_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("users.id"), nullable=False
    )
    provider: Mapped[TokenUsageProvider] = mapped_column(
        Enum(
            TokenUsageProvider,
            name="token_usage_provider_enum",
            create_type=False,
            values_callable=lambda e: [m.value for m in e],
        ),
        nullable=False,
    )
    model: Mapped[str] = mapped_column(String(100), nullable=False)
    action_type: Mapped[TokenUsageActionType] = mapped_column(
        Enum(
            TokenUsageActionType,
            name="token_usage_action_type_enum",
            create_type=False,
            values_callable=lambda e: [m.value for m in e],
        ),
        nullable=False,
    )
    input_tokens: Mapped[int] = mapped_column(Integer, nullable=False)
    output_tokens: Mapped[int] = mapped_column(Integer, nullable=False)
    cached_input_tokens: Mapped[int] = mapped_column(
        Integer, nullable=False, server_default=text("0")
    )
    cache_write_input_tokens: Mapped[int] = mapped_column(
        Integer, nullable=False, server_default=text("0")
    )
    input_audio_tokens: Mapped[int] = mapped_column(
        Integer, nullable=False, server_default=text("0")
    )
    output_audio_tokens: Mapped[int] = mapped_column(
        Integer, nullable=False, server_default=text("0")
    )
    is_cached: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("false"))
    cost_euro: Mapped[Decimal] = mapped_column(Numeric(10, 6), nullable=False)
    latency_ms: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[TokenUsageStatus] = mapped_column(
        Enum(
            TokenUsageStatus,
            name="token_usage_status_enum",
            create_type=False,
            values_callable=lambda e: [m.value for m in e],
        ),
        nullable=False,
    )
    related_entity_type: Mapped[TokenUsageRelatedEntityType | None] = mapped_column(
        Enum(
            TokenUsageRelatedEntityType,
            name="token_usage_related_entity_type_enum",
            create_type=False,
            values_callable=lambda e: [m.value for m in e],
        ),
        nullable=True,
    )
    related_entity_id: Mapped[UUID | None] = mapped_column(PG_UUID(as_uuid=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=False), nullable=False, server_default=func.now()
    )
