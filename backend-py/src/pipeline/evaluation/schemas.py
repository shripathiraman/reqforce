from __future__ import annotations

from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field

from src.pipeline.evaluation.models import EvaluationRunStatus
from src.schemas import CamelModel, UtcDatetime

MetricName = Literal[
    "correctness", "faithfulness", "completeness", "relevancy", "structural_quality"
]
MetricSet = Literal["lite", "full"]
METRICS: dict[MetricSet, list[MetricName]] = {
    "lite": ["correctness", "faithfulness"],
    "full": ["correctness", "faithfulness", "completeness", "relevancy", "structural_quality"],
}


class TestStepPayload(BaseModel):
    step: int | None = None
    step_number: int | None = None
    action: str
    data: str | None = None
    input_data: str | None = None
    expected_result: str | None = None
    precondition: str | None = None


class TestCasePayload(BaseModel):
    test_case_id: int | str
    title: str
    steps: list[TestStepPayload] = Field(default_factory=list)
    expected_result: str | None = None
    module: str | None = None
    type: str | None = None
    priority: str | None = None
    tags: list[str] = Field(default_factory=list)


class EvaluationItemRequest(BaseModel):
    """What the engine compares. The items of the Langfuse dataset have this shape too."""

    test_case: TestCasePayload
    requirement_text: str
    acceptance_criteria: list[str] = Field(default_factory=list)
    jira_description: str | None = None
    metric_names: list[MetricName] = Field(default_factory=lambda: list(METRICS["full"]))


class MetricEvaluationResult(BaseModel):
    score: float = Field(ge=0.0, le=1.0)
    passed: bool
    reason: str


class EvaluationItemResult(BaseModel):
    metrics: dict[str, MetricEvaluationResult]
    overall_score: float = Field(ge=0.0, le=1.0)
    passed: bool
    eval_duration_ms: int = Field(ge=0)


class TriggerEvaluationRequest(CamelModel):
    test_case_ids: list[UUID] = Field(min_length=1, max_length=500)
    metric_set: MetricSet = "lite"


class TriggerEvaluationResponse(CamelModel):
    run_id: UUID
    status: EvaluationRunStatus
    metric_set: str
    test_case_count: int
    average_score: float | None


class ResultResponse(CamelModel):
    run_id: UUID
    test_case_id: UUID
    test_case_ref: str | None
    title: str | None
    metrics: dict[str, MetricEvaluationResult]
    overall_score: float
    passed: bool
    cost_euro: float
    eval_duration_ms: int
    model_used: str | None
    evaluated_at: UtcDatetime = Field(validation_alias="created_at")


class RunResponse(CamelModel):
    run_id: UUID = Field(validation_alias="id")
    status: EvaluationRunStatus
    metric_set: str
    test_case_count: int
    passed_count: int
    failed_count: int
    average_score: float | None
    actual_cost_euro: float
    error_message: str | None
    started_at: UtcDatetime | None
    completed_at: UtcDatetime | None
    results: list[ResultResponse] = []
