from __future__ import annotations

from datetime import date
from typing import Any
from uuid import UUID

from pydantic import Field

from src.schemas import CamelModel, Pagination, UtcDatetime
from src.workspace.export.models import ExportFormat, ExportStatus
from src.workspace.test_cases.models import TestCasePriority, TestCaseStatus, TestCaseType


class ExportFilters(CamelModel):
    status: TestCaseStatus | None = None
    priority: TestCasePriority | None = None
    test_case_type: TestCaseType | None = None
    module: str | None = None
    # One Jira key, or several with commas
    ticket_key: str | None = None
    # Both days count
    start_date: date | None = None
    end_date: date | None = None


class PreviewQuery(ExportFilters):
    format: ExportFormat = ExportFormat.CSV


class ExportConfig(CamelModel):
    include_steps: bool = True
    # Module, type, priority and status
    include_metadata: bool = True
    include_tags: bool = True


class CreateExportRequest(CamelModel):
    format: ExportFormat = ExportFormat.CSV
    export_name: str | None = Field(default=None, max_length=255)
    # Exports these and ignores the filters
    test_case_ids: list[UUID] = []
    filters: ExportFilters = ExportFilters()
    config: ExportConfig = ExportConfig()


class ExportPreview(CamelModel):
    records: int
    estimated_size: str
    estimated_time: str


class ExportJobResponse(CamelModel):
    id: UUID
    user_id: UUID
    format: ExportFormat
    status: ExportStatus
    filters: dict[str, Any] | None
    test_case_count: int
    file_name: str | None
    export_name: str | None
    file_size: int | None
    error_message: str | None
    completed_at: UtcDatetime | None
    created_at: UtcDatetime


class ExportHistory(CamelModel):
    data: list[ExportJobResponse]
    pagination: Pagination
