from __future__ import annotations

from typing import Annotated, Any, Literal
from uuid import UUID

from pydantic import Field

from src.pipeline.generator.models import GenerationJobStatus
from src.platform.llm.agent import Provenance
from src.schemas import CamelModel, Pagination, UtcDatetime
from src.workspace.test_cases.models import TestCasePriority, TestCaseType

# ── What the model must return ───────────────────────────────────────


class GeneratedStep(CamelModel):
    action: str = Field(min_length=5, description="The When, without the keyword")
    input_data: str = Field(default="", description="Values that do not fit a sentence")
    expected_result: str = Field(min_length=5, description="The Then, without the keyword")
    precondition: str = Field(default="", description="The Given, without the keyword")


class GeneratedTestCase(CamelModel):
    title: str = Field(min_length=10, max_length=500, description="The outcome, not the action")
    module: str = Field(min_length=1, max_length=255)
    type: TestCaseType
    priority: TestCasePriority
    tags: list[str] = Field(description="Feature area, test type and risk area")
    acceptance_criteria: list[int] = Field(
        description="The numbers of the acceptance criteria that this covers. Empty if none"
    )
    steps: list[GeneratedStep] = Field(min_length=1)


class GenerationOutput(CamelModel):
    test_cases: list[GeneratedTestCase] = Field(min_length=1)


# ── What a job is told, and what it reports ──────────────────────────


class GenerationOptions(CamelModel):
    test_case_types: list[TestCaseType] = []
    priority: Literal["normal", "high"] = "normal"


class JobOptions(GenerationOptions):
    # Write one replacement for this test case
    replaces: UUID | None = None
    # Keep the test cases and add what they do not cover
    missing_only: bool = False


class CoverageSummary(CamelModel):
    # Titles of test cases by acceptance criterion
    acceptance_criteria_mapping: dict[str, list[str]]
    uncovered: list[str]


class JobProgress(CamelModel):
    """The names are those of the queue page."""

    stage: Literal["queued", "generating", "completed", "failed"]
    progress: int
    test_cases_generated: int = 0
    positive_count: int = 0
    negative_count: int = 0
    boundary_count: int = 0
    edge_case_count: int = 0
    input_tokens: int = 0
    output_tokens: int = 0
    estimated_cost_eur: float = 0
    coverage_summary: CoverageSummary | None = None
    provenance: Provenance | None = None


# ── Requests and responses ───────────────────────────────────────────


class QueueGenerationRequest(CamelModel):
    ticket_ids: list[UUID] = Field(min_length=1, max_length=100)
    options: GenerationOptions = GenerationOptions()


class QueuedJob(CamelModel):
    job_id: UUID
    ticket_id: UUID
    ticket_key: str
    status: GenerationJobStatus
    queued_at: UtcDatetime


class QueueError(CamelModel):
    ticket_id: UUID
    error: str


class QueueGenerationResponse(CamelModel):
    jobs: list[QueuedJob]
    errors: list[QueueError]


class BatchGenerationResponse(CamelModel):
    queued: int
    job_ids: list[UUID]
    errors: list[QueueError]


class JobFilters(CamelModel):
    page: int = Field(default=1, ge=1)
    page_size: int = Field(default=20, ge=1, le=100)
    status: GenerationJobStatus | None = None
    search: Annotated[str | None, Field(max_length=200)] = None


class JobResponse(CamelModel):
    id: UUID
    ticket_id: UUID
    ticket_key: str
    ticket_summary: str
    user_id: UUID
    status: GenerationJobStatus
    # Jobs of the legacy backend have other fields here
    progress: dict[str, Any] | None
    options: dict[str, Any] | None
    error_message: str | None
    retry_count: int
    started_at: UtcDatetime | None
    completed_at: UtcDatetime | None
    created_at: UtcDatetime
    updated_at: UtcDatetime


class JobListResponse(CamelModel):
    data: list[JobResponse]
    pagination: Pagination


class JobStatsResponse(CamelModel):
    total_jobs: int
    active_jobs: int
    success_rate: float
    total_cost: float


class MessageResponse(CamelModel):
    message: str
