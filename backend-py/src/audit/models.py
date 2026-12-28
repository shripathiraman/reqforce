from __future__ import annotations

import enum
from datetime import datetime
from typing import Any
from uuid import UUID

from sqlalchemy import DateTime, Enum, String, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.sql import func

from src.database import Base


class AuditActionType(str, enum.Enum):
    LOGIN = "login"
    GENERATE = "generate"
    APPROVE = "approve"
    REJECT = "reject"
    EDIT = "edit"
    REGENERATE = "regenerate"
    EXPORT = "export"
    CONFIG_CHANGE = "config_change"
    USER_CREATE = "user_create"
    USER_UPDATE = "user_update"
    PARSE = "parse"
    PASSWORD_CHANGED = "password_changed"
    INTEGRATION_CONNECTED = "integration_connected"
    TEMPLATE_CREATE = "template_create"
    TEMPLATE_UPDATE = "template_update"
    TEMPLATE_DELETE = "template_delete"
    SCORING_CONFIG_UPDATE = "scoring_config_update"
    SCORING_CONFIG_ROLLBACK = "scoring_config_rollback"
    NEW = "new"
    DELETE = "delete"


class AuditEntityType(str, enum.Enum):
    TEST_CASE = "test_case"
    TEST_STEP = "test_step"
    JIRA_TICKET = "jira_ticket"
    USER = "user"
    SETTINGS = "settings"
    EXPORT = "export"
    TEMPLATE = "template"
    SCORING_CONFIG = "scoring_config"
    CONFIGURATION = "configuration"


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), primary_key=True, server_default=text("uuid_generate_v4()")
    )
    user_id: Mapped[UUID] = mapped_column(PG_UUID(as_uuid=True), nullable=False)
    user_name: Mapped[str] = mapped_column(
        String(255), nullable=False, server_default=text("'System'")
    )
    user_role: Mapped[str] = mapped_column(String(50), nullable=False)
    action_type: Mapped[AuditActionType] = mapped_column(
        Enum(
            AuditActionType,
            name="audit_logs_action_type_enum",
            create_type=False,
            values_callable=lambda e: [m.value for m in e],
        ),
        nullable=False,
    )
    entity_type: Mapped[AuditEntityType] = mapped_column(
        Enum(
            AuditEntityType,
            name="audit_logs_entity_type_enum",
            create_type=False,
            values_callable=lambda e: [m.value for m in e],
        ),
        nullable=False,
    )
    entity_id: Mapped[str | None] = mapped_column(String(255), nullable=True)
    before_snapshot: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    after_snapshot: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    ip_address: Mapped[str | None] = mapped_column(String(45), nullable=True)
    user_agent: Mapped[str | None] = mapped_column(String(500), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=False), nullable=False, server_default=func.now()
    )
