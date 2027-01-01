from __future__ import annotations

import enum
from datetime import datetime
from typing import Any
from uuid import UUID

from sqlalchemy import Boolean, DateTime, Enum, Float, Integer, SmallInteger, String, Text, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.sql import func

from src.database import Base
from src.langfuse_client import trace_url


class JiraTicketStatus(enum.StrEnum):
    READY_FOR_PARSING = "ready_for_parsing"
    PARSING = "parsing"
    SCORING = "scoring"
    REVIEW_REQUIRED = "review_required"
    GENERATION_QUEUED = "generation_queued"
    GENERATING = "generating"
    GENERATED = "generated"
    REJECTED = "rejected"
    NEEDS_FIX = "needs_fix"
    CANCELLED = "cancelled"
    REPROCESSING_REQUIRED = "reprocessing_required"
    NEW = "new"
    UPDATED = "updated"
    COMPLETED = "completed"
    READY_FOR_GENERATION = "ready_for_generation"
    SKIPPED = "skipped"


def requirement_score_label(score: int | None, pct: int | None) -> str:
    if score is None:
        return "Unscored"
    if (pct or 0) >= 80:
        return "Good"
    return "Needs Improvement" if (pct or 0) >= 60 else "Poor"


class JiraProject(Base):
    __tablename__ = "jira_projects"

    id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), primary_key=True, server_default=text("uuid_generate_v4()")
    )
    project_key: Mapped[str] = mapped_column(String(50), nullable=False)
    project_name: Mapped[str] = mapped_column(String(255), nullable=False)
    polling_enabled: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=text("true")
    )
    allowed_issue_types: Mapped[list[Any]] = mapped_column(
        JSONB, nullable=False, server_default=text("'[]'::jsonb")
    )
    trigger_statuses: Mapped[list[Any]] = mapped_column(
        JSONB, nullable=False, server_default=text("'[]'::jsonb")
    )
    sync_mode: Mapped[str] = mapped_column(
        String, nullable=False, server_default=text("'manual'")
    )
    fields_to_extract: Mapped[list[Any]] = mapped_column(
        JSONB, nullable=False, server_default=text("'[]'::jsonb")
    )
    conditions: Mapped[list[Any]] = mapped_column(
        JSONB, nullable=False, server_default=text("'[]'::jsonb")
    )
    created_by: Mapped[UUID] = mapped_column(PG_UUID(as_uuid=True), nullable=False)
    last_synced_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=False), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=False), nullable=False, server_default=func.now(), onupdate=func.now()
    )


class JiraTicket(Base):
    __tablename__ = "jira_tickets"

    id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), primary_key=True, server_default=text("uuid_generate_v4()")
    )
    jira_key: Mapped[str] = mapped_column(String(50), nullable=False)
    jira_id: Mapped[str] = mapped_column(String(100), nullable=False)
    project_id: Mapped[UUID] = mapped_column(PG_UUID(as_uuid=True), nullable=False)
    summary: Mapped[str] = mapped_column(String(500), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    jira_status: Mapped[str | None] = mapped_column(String(100), nullable=True)
    priority: Mapped[str | None] = mapped_column(String(100), nullable=True)
    issue_type: Mapped[str | None] = mapped_column(String(100), nullable=True)
    assignee: Mapped[str | None] = mapped_column(String(255), nullable=True)
    reporter: Mapped[str | None] = mapped_column(String(255), nullable=True)
    story_points: Mapped[float | None] = mapped_column(Float, nullable=True)
    labels: Mapped[list[Any] | None] = mapped_column(JSONB, nullable=True)
    custom_fields: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    raw_content: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    parsed_fields: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    module: Mapped[str | None] = mapped_column(String(255), nullable=True)
    sprint_id: Mapped[str | None] = mapped_column(String(100), nullable=True)
    acceptance_criteria: Mapped[Any | None] = mapped_column(JSONB, nullable=True)
    status: Mapped[JiraTicketStatus] = mapped_column(
        Enum(
            JiraTicketStatus,
            name="jira_tickets_status_enum",
            create_type=False,
            values_callable=lambda e: [m.value for m in e],
        ),
        nullable=False,
        server_default=JiraTicketStatus.NEW.value,
    )
    fetched_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    parsed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    fetched_by: Mapped[UUID | None] = mapped_column(PG_UUID(as_uuid=True), nullable=True)
    requirement_score: Mapped[int | None] = mapped_column(SmallInteger, nullable=True)
    requirement_score_pct: Mapped[int | None] = mapped_column(SmallInteger, nullable=True)
    requirement_scored_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    requirement_evaluation: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    requirement_score_version: Mapped[int] = mapped_column(
        SmallInteger, nullable=False, server_default=text("1")
    )
    parse_retry_count: Mapped[int] = mapped_column(
        Integer, nullable=False, server_default=text("0")
    )
    score_retry_count: Mapped[int] = mapped_column(
        Integer, nullable=False, server_default=text("0")
    )
    last_error: Mapped[str | None] = mapped_column(Text, nullable=True)
    content_changed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    hitl_required: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=False), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=False), nullable=False, server_default=func.now(), onupdate=func.now()
    )

    @property
    def requirement_score_label(self) -> str:
        return requirement_score_label(self.requirement_score, self.requirement_score_pct)

    @property
    def jira_updated_at(self) -> str | None:
        """The version of the issue that ReqForce has."""
        updated = ((self.raw_content or {}).get("fields") or {}).get("updated")
        return str(updated) if updated else None

    @property
    def readable_evaluation(self) -> dict[str, Any] | None:
        """Without the results of an older FastAPI version, which have no breakdown to show."""
        evaluation = self.requirement_evaluation
        if not evaluation or "breakdown" not in evaluation:
            return None
        url = trace_url(evaluation.get("langfuseTraceId"))
        return {**evaluation, "langfuseTraceUrl": url} if url else evaluation


class JiraWebhook(Base):
    __tablename__ = "jira_webhooks"

    id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), primary_key=True, server_default=text("uuid_generate_v4()")
    )
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    jira_webhook_id: Mapped[str | None] = mapped_column(String(255), nullable=True)
    callback_url: Mapped[str] = mapped_column(String(500), nullable=False)
    events: Mapped[str] = mapped_column(Text, nullable=False)
    secret: Mapped[str] = mapped_column(String(255), nullable=False)
    project_key: Mapped[str | None] = mapped_column(String(50), nullable=True)
    active: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("true"))
    created_by: Mapped[UUID] = mapped_column(PG_UUID(as_uuid=True), nullable=False)
    last_triggered_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    trigger_count: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text("0"))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=False), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=False), nullable=False, server_default=func.now(), onupdate=func.now()
    )


class ProjectMember(Base):
    __tablename__ = "project_members"

    id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), primary_key=True, server_default=text("uuid_generate_v4()")
    )
    project_key: Mapped[str] = mapped_column(String(50), nullable=False)
    user_id: Mapped[UUID] = mapped_column(PG_UUID(as_uuid=True), nullable=False)
    added_by: Mapped[UUID] = mapped_column(PG_UUID(as_uuid=True), nullable=False)
    added_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=False), nullable=False, server_default=func.now()
    )
