from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import Any
from uuid import UUID

from sqlalchemy import DateTime, Integer, Numeric, String, Text, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.sql import func

from src.database import Base


class ModuleCoverage(Base):
    __tablename__ = "module_coverage"

    id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), primary_key=True, server_default=text("uuid_generate_v4()")
    )
    workspace_id: Mapped[UUID | None] = mapped_column(PG_UUID(as_uuid=True), nullable=True)
    sprint_id: Mapped[str | None] = mapped_column(String(100), nullable=True)
    module_name: Mapped[str] = mapped_column(String(100), nullable=False)
    total_tickets: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text("0"))
    covered_tickets: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text("0"))
    partial_tickets: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text("0"))
    missing_tickets: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text("0"))
    avg_coverage_score: Mapped[Decimal] = mapped_column(
        Numeric(5, 2), nullable=False, server_default=text("0")
    )
    computed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=False), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=False), nullable=False, server_default=func.now(), onupdate=func.now()
    )


class TicketCoverage(Base):
    __tablename__ = "ticket_coverage"

    id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), primary_key=True, server_default=text("uuid_generate_v4()")
    )
    workspace_id: Mapped[UUID | None] = mapped_column(PG_UUID(as_uuid=True), nullable=True)
    ticket_id: Mapped[str] = mapped_column(String(50), nullable=False)
    ticket_title: Mapped[str | None] = mapped_column(Text, nullable=True)
    module: Mapped[str | None] = mapped_column(String(100), nullable=True)
    priority: Mapped[str | None] = mapped_column(String(20), nullable=True)
    test_case_count: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text("0"))
    expected_test_count: Mapped[int] = mapped_column(
        Integer, nullable=False, server_default=text("0")
    )
    coverage_score: Mapped[Decimal] = mapped_column(
        Numeric(5, 2), nullable=False, server_default=text("0")
    )
    gap_analysis: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    coverage_status: Mapped[str | None] = mapped_column(String(20), nullable=True)
    last_computed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    sprint_id: Mapped[str | None] = mapped_column(String(100), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=False), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=False), nullable=False, server_default=func.now(), onupdate=func.now()
    )
