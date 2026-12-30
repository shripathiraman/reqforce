from __future__ import annotations

from typing import Annotated, Literal
from uuid import UUID

from pydantic import BeforeValidator, Field, computed_field

from src.schemas import CamelModel, Pagination, UtcDatetime
from src.workspace.test_cases.models import TestCasePriority, TestCaseStatus, TestCaseType


class TestCaseFilters(CamelModel):
    page: int = Field(default=1, ge=1)
    page_size: int = Field(default=20, ge=1, le=100)
    status: TestCaseStatus | None = None
    type: TestCaseType | None = None
    priority: TestCasePriority | None = None
    ticket_id: UUID | None = None
    module: str | None = None
    project_key: str | None = None
    story_key: str | None = None
    search: str | None = None


class StepInput(CamelModel):
    step_number: int = Field(ge=1)
    action: str
    expected_result: str
    input_data: str | None = None
    precondition: str | None = None


class UpdateTestCaseRequest(CamelModel):
    """Only the fields that are sent change. A list of steps replaces all saved steps."""

    title: str = Field(default="", min_length=1, max_length=500)
    module: str | None = Field(default=None, max_length=255)
    type: TestCaseType = TestCaseType.POSITIVE
    priority: TestCasePriority = TestCasePriority.MEDIUM
    tags: list[str] = []
    steps: list[StepInput] = []


class RejectRequest(CamelModel):
    reason: str = Field(min_length=1)


class BulkActionRequest(CamelModel):
    test_case_ids: list[UUID] = Field(min_length=1)
    action: Literal["approve", "reject", "archive"]
    reason: str | None = None


class BulkActionResponse(CamelModel):
    updated: int
    action: str


class RegenerateResponse(CamelModel):
    message: str
    test_case_id: UUID


class StepResponse(CamelModel):
    id: UUID
    test_case_id: UUID
    step_number: int
    action: str
    input_data: str | None
    expected_result: str
    precondition: str | None


class TestCaseResponse(CamelModel):
    id: UUID
    test_case_id: int
    ticket_id: UUID
    title: str
    module: str | None
    type: TestCaseType
    priority: TestCasePriority
    status: TestCaseStatus
    tags: Annotated[list[str], BeforeValidator(lambda tags: tags or [])]
    traceability_link: str | None
    generated_by_model: str | None
    generated_by_provider: str | None
    tokens_input: int
    tokens_output: int
    generation_cost: float
    generation_job_id: UUID | None
    rejection_reason: str | None
    approved_at: UtcDatetime | None
    approved_by: UUID | None
    created_at: UtcDatetime
    updated_at: UtcDatetime

    # The names that the web app uses
    @computed_field(alias="ticketKey")  # type: ignore[prop-decorator]
    @property
    def ticket_key(self) -> str | None:
        return self.traceability_link

    @computed_field(alias="estimatedCostEur")  # type: ignore[prop-decorator]
    @property
    def estimated_cost_eur(self) -> float:
        return self.generation_cost


class TestCaseDetailResponse(TestCaseResponse):
    steps: list[StepResponse]


class TestCaseListResponse(CamelModel):
    data: list[TestCaseResponse]
    pagination: Pagination
