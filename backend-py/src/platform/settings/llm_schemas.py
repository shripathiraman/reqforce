"""The settings of the LLM page. The defaults are the factory settings."""

from __future__ import annotations

from typing import Literal

from pydantic import Field

from src.schemas import CamelModel

Workflow = Literal[
    "requirementParsing",
    "requirementScoring",
    "testCaseGeneration",
    "deepevalEvaluation",
    "smartHelper",
    "intentClassification",
]


class ProviderSettings(CamelModel):
    provider: str
    # Encrypted when stored, masked in a response
    api_key: str = ""
    simple_model: str = ""
    large_model: str = ""


class WorkflowTuning(CamelModel):
    temperature: float = Field(default=0.1, ge=0, le=2)
    max_tokens: int = Field(default=1024, ge=1)
    timeout_ms: int = Field(default=30000, ge=1)
    top_p: float = Field(default=1.0, ge=0, le=1)
    frequency_penalty: float = 0
    presence_penalty: float = 0
    response_mode: Literal["text", "json", "schema"] = "schema"
    streaming: bool = False
    retry_count: int = Field(default=2, ge=0)
    budget_ceiling_usd: float = Field(default=0.05, ge=0)
    logging_enabled: bool = True
    primary_model: str | None = None
    fallback_model: str | None = None


class ScoringTuning(WorkflowTuning):
    # In percent. If the AI is less sure, its correction does not count and a person decides.
    confidence_limit: int = Field(default=70, ge=0, le=100)


class LlmSettings(CamelModel):
    primary: ProviderSettings = ProviderSettings(
        provider="groq",
        simple_model="openai/gpt-oss-20b",
        large_model="openai/gpt-oss-120b",
    )
    fallback: ProviderSettings = ProviderSettings(
        provider="openai", simple_model="gpt-6-luna", large_model="gpt-6.2-sol"
    )
    max_concurrency: int = Field(default=5, ge=1)
    retry_count: int = Field(default=2, ge=0)
    retry_backoff_base_ms: int = Field(default=1000, ge=0)
    requirement_parsing: WorkflowTuning = WorkflowTuning(timeout_ms=15000)
    requirement_scoring: ScoringTuning = ScoringTuning(max_tokens=1200, timeout_ms=20000)
    test_case_generation: WorkflowTuning = WorkflowTuning(
        temperature=0.3,
        max_tokens=4096,
        timeout_ms=60000,
        response_mode="json",
        budget_ceiling_usd=0.10,
    )
    deepeval_evaluation: WorkflowTuning = WorkflowTuning(temperature=0, retry_count=1)
    smart_helper: WorkflowTuning = WorkflowTuning(
        temperature=0.5,
        max_tokens=2048,
        response_mode="text",
        streaming=True,
        budget_ceiling_usd=0.08,
    )
    intent_classification: WorkflowTuning = WorkflowTuning(
        temperature=0.2,
        max_tokens=256,
        timeout_ms=10000,
        response_mode="json",
        retry_count=1,
        budget_ceiling_usd=0.01,
    )


class TestLlmConnectionRequest(CamelModel):
    provider: str = Field(min_length=1)
    api_key: str = Field(min_length=1)


class LlmConnectionResult(CamelModel):
    success: bool
    message: str


class TestWorkflowRequest(CamelModel):
    workflow: Workflow


class WorkflowProviderResult(LlmConnectionResult):
    provider: str
    model: str


class WorkflowTestResult(CamelModel):
    primary: WorkflowProviderResult
    fallback: WorkflowProviderResult


class ProviderStatus(CamelModel):
    provider: str
    label: str
    connected: bool
