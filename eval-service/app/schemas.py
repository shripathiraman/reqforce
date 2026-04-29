from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field


MetricName = Literal["correctness", "faithfulness", "completeness", "relevancy", "structural_quality"]


class TestStepPayload(BaseModel):
    step: int | None = None
    step_number: int | None = None
    action: str
    data: str | None = None
    input_data: str | None = None
    expected_result: str | None = None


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
    test_case: TestCasePayload
    requirement_text: str
    acceptance_criteria: list[str] = Field(default_factory=list)
    jira_description: str | None = None
    metric_names: list[MetricName] = Field(default_factory=lambda: ["correctness", "faithfulness", "completeness", "relevancy", "structural_quality"])


class SingleEvaluationRequest(EvaluationItemRequest):
    pass


class BatchEvaluationRequest(BaseModel):
    items: list[EvaluationItemRequest]
    metric_names: list[MetricName] | None = None
    concurrency: int = Field(default=4, ge=1, le=10)


class MetricEvaluationResult(BaseModel):
    score: float = Field(ge=0.0, le=1.0)
    passed: bool
    reason: str


class EvaluationResult(BaseModel):
    test_case_id: int | str
    metrics: dict[str, MetricEvaluationResult]
    overall_score: float = Field(ge=0.0, le=1.0)
    passed: bool
    cost_euro: float = Field(ge=0.0)
    eval_duration_ms: int = Field(ge=0)
    model_used: str
    prompt_tokens: int = Field(ge=0)
    completion_tokens: int = Field(ge=0)
    engine: Literal["deepeval", "heuristic"]


class SingleEvaluationResponse(EvaluationResult):
    pass


class BatchEvaluationMetadata(BaseModel):
    metric_set: str
    model: str
    timestamp: datetime
    engine: Literal["deepeval", "heuristic"]


class BatchEvaluationResponse(BaseModel):
    results: list[EvaluationResult]
    total_duration_ms: int = Field(ge=0)
    cost_euro: float = Field(ge=0.0)
    failed_count: int = Field(ge=0)
    metadata: BatchEvaluationMetadata


class MetricsResponse(BaseModel):
    metrics: list[str]


class HealthResponse(BaseModel):
    status: Literal["ok"]
    engine: Literal["deepeval", "heuristic"]
    available_metrics: list[str]
    details: dict[str, Any]
