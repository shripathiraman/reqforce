from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import Any
from uuid import UUID

from sqlalchemy import Boolean, DateTime, Integer, Numeric, String, Text, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.sql import func

from src.database import Base


class ProjectScoringConfig(Base):
    """The rule set of a project. Only `template_id` and `is_active` count.

    The other columns belong to the NestJS backend, which shares the schema.
    """

    __tablename__ = "project_scoring_configs"

    id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), primary_key=True, server_default=text("uuid_generate_v4()")
    )
    project_id: Mapped[UUID] = mapped_column(PG_UUID(as_uuid=True), nullable=False)
    template_id: Mapped[UUID] = mapped_column(PG_UUID(as_uuid=True), nullable=False)
    rule_overrides: Mapped[dict[str, Any] | list[Any] | None] = mapped_column(JSONB, nullable=True)
    prompt_override_tags: Mapped[dict[str, Any] | list[Any] | None] = mapped_column(JSONB, nullable=True)
    custom_prompt: Mapped[str | None] = mapped_column(Text, nullable=True)
    threshold_blocker: Mapped[int] = mapped_column(
        Integer, nullable=False, server_default=text("3")
    )
    threshold_refinement: Mapped[int] = mapped_column(
        Integer, nullable=False, server_default=text("7")
    )
    rule_engine_weight: Mapped[Decimal] = mapped_column(
        Numeric(3, 2), nullable=False, server_default=text("0.5")
    )
    llm_adjustment_weight: Mapped[Decimal] = mapped_column(
        Numeric(3, 2), nullable=False, server_default=text("0.5")
    )
    strategy_mapping: Mapped[dict[str, Any]] = mapped_column(
        JSONB,
        nullable=False,
        server_default=text(
            """'{"0-3": "MAJOR_REVISION", "4-6": "QUICK_FIX", "7-9": "READY"}'::jsonb"""
        ),
    )
    llm_model: Mapped[str | None] = mapped_column(String(100), nullable=True)
    llm_max_tokens: Mapped[int] = mapped_column(
        Integer, nullable=False, server_default=text("1500")
    )
    llm_confidence_threshold: Mapped[int] = mapped_column(
        Integer, nullable=False, server_default=text("70")
    )
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("true"))
    created_by: Mapped[UUID] = mapped_column(PG_UUID(as_uuid=True), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=False), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=False), nullable=False, server_default=func.now(), onupdate=func.now()
    )
    tenant_id: Mapped[UUID | None] = mapped_column(PG_UUID(as_uuid=True), nullable=True)


class ScoringConfigVersion(Base):
    """Written until 2026-12-31. The audit log records the changes now."""

    __tablename__ = "scoring_config_versions"

    id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), primary_key=True, server_default=text("uuid_generate_v4()")
    )
    config_id: Mapped[UUID] = mapped_column(PG_UUID(as_uuid=True), nullable=False)
    config_snapshot: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    changed_by: Mapped[UUID] = mapped_column(PG_UUID(as_uuid=True), nullable=False)
    change_summary: Mapped[str | None] = mapped_column(String(500), nullable=True)
    is_current: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("false"))
    can_rollback: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("true"))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=False), nullable=False, server_default=func.now()
    )
