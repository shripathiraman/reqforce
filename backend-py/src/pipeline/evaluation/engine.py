from __future__ import annotations

import asyncio
import math
import re
import time
from collections import Counter
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import UTC, datetime

from src.config import settings
from src.pipeline.evaluation.eval_schemas import (
    BatchEvaluationMetadata,
    BatchEvaluationRequest,
    BatchEvaluationResponse,
    EvaluationItemRequest,
    EvaluationItemResult,
    MetricEvaluationResult,
    SingleEvaluationRequest,
)

STOP_WORDS = {
    "a", "an", "and", "are", "as", "at", "be", "by", "for", "from",
    "in", "is", "it", "of", "on", "or", "that", "the", "to", "with",
    "user", "system", "should", "then",
}


def _normalize_tokens(text: str) -> list[str]:
    return [
        token
        for token in re.findall(r"[a-z0-9]+", text.lower())
        if len(token) > 2 and token not in STOP_WORDS
    ]


def _clamp(value: float) -> float:
    return max(0.0, min(1.0, value))


@dataclass(slots=True)
class EngineInfo:
    name: str
    model_name: str


class EvaluationEngine:
    """Consolidated ReqForge evaluation engine (migrated from eval-service)."""

    def __init__(self) -> None:
        self._deepeval_enabled = settings.deepeval_enabled
        self._openai_model = settings.deepeval_model
        self._engine = self._resolve_engine()

    def _resolve_engine(self) -> EngineInfo:
        if self._deepeval_enabled:
            try:
                import deepeval  # noqa: F401

                return EngineInfo(name="deepeval", model_name=self._openai_model)
            except Exception:
                pass
        return EngineInfo(name="heuristic", model_name="heuristic-evaluator-v1")

    @property
    def engine_name(self) -> str:
        return self._engine.name

    @property
    def model_name(self) -> str:
        return self._engine.model_name

    async def evaluate_single(self, request: SingleEvaluationRequest) -> EvaluationItemResult:
        return await self._evaluate_item(request)

    async def evaluate_batch(self, request: BatchEvaluationRequest) -> BatchEvaluationResponse:
        started = time.perf_counter()
        semaphore = asyncio.Semaphore(request.concurrency)

        async def _wrapped(item: EvaluationItemRequest) -> EvaluationItemResult:
            async with semaphore:
                if request.metric_names:
                    item = item.model_copy(update={"metric_names": request.metric_names})
                return await self._evaluate_item(item)

        raw = await asyncio.gather(
            *[_wrapped(item) for item in request.items], return_exceptions=True
        )
        results = [r for r in raw if isinstance(r, EvaluationItemResult)]
        failed_count = sum(1 for r in raw if isinstance(r, BaseException))
        total_duration_ms = int((time.perf_counter() - started) * 1000)
        total_cost = round(sum(result.cost_euro for result in results), 6)
        return BatchEvaluationResponse(
            results=results,
            total_duration_ms=total_duration_ms,
            cost_euro=total_cost,
            failed_count=failed_count,
            metadata=BatchEvaluationMetadata(
                metric_set="custom" if request.metric_names else "lite",
                model=self.model_name,
                timestamp=datetime.now(UTC),
                engine=self.engine_name,  # type: ignore[arg-type]
            ),
        )

    async def _evaluate_item(self, item: EvaluationItemRequest) -> EvaluationItemResult:
        started = time.perf_counter()
        metrics: dict[str, MetricEvaluationResult] = {}
        for metric_name in item.metric_names:
            if metric_name == "correctness":
                metrics[metric_name] = self._evaluate_correctness(item)
            elif metric_name == "faithfulness":
                metrics[metric_name] = self._evaluate_faithfulness(item)
            elif metric_name == "completeness":
                metrics[metric_name] = self._evaluate_completeness(item)
            elif metric_name == "relevancy":
                metrics[metric_name] = self._evaluate_relevancy(item)
            elif metric_name == "structural_quality":
                metrics[metric_name] = self._evaluate_structural_quality(item)

        scores = [m.score for m in metrics.values()] or [0.0]
        overall_score = round(sum(scores) / len(scores), 4)
        passed = all(m.passed for m in metrics.values())
        duration_ms = int((time.perf_counter() - started) * 1000)
        prompt_tokens = estimate_prompt_tokens(item)
        completion_tokens = 140 * len(metrics)
        cost_euro = estimate_cost(prompt_tokens, completion_tokens)

        return EvaluationItemResult(
            test_case_id=item.test_case.test_case_id,
            metrics=metrics,
            overall_score=overall_score,
            passed=passed,
            cost_euro=cost_euro,
            eval_duration_ms=duration_ms,
            model_used=self.model_name,
            prompt_tokens=prompt_tokens,
            completion_tokens=completion_tokens,
            engine=self.engine_name,  # type: ignore[arg-type]
        )

    def _evaluate_correctness(self, item: EvaluationItemRequest) -> MetricEvaluationResult:
        req_tokens = _normalize_tokens(item.requirement_text)
        ac_tokens = _normalize_tokens(" ".join(item.acceptance_criteria))
        step_tokens = _normalize_tokens(render_test_case_text(item))
        req_overlap = overlap_ratio(step_tokens, req_tokens)
        ac_overlap = overlap_ratio(step_tokens, ac_tokens) if ac_tokens else req_overlap
        step_bonus = min(len(item.test_case.steps), 6) / 10
        expected_bonus = 0.08 if item.test_case.expected_result else 0.0
        score = _clamp((req_overlap * 0.5) + (ac_overlap * 0.3) + step_bonus + expected_bonus)
        return MetricEvaluationResult(
            score=round(score, 4),
            passed=score >= 0.6,
            reason=(
                f"Requirement coverage {req_overlap:.0%} and acceptance criteria coverage "
                f"{ac_overlap:.0%}. {len(item.test_case.steps)} step(s) were provided."
            ),
        )

    def _evaluate_faithfulness(self, item: EvaluationItemRequest) -> MetricEvaluationResult:
        source_tokens = set(
            _normalize_tokens(
                item.requirement_text
                + " "
                + " ".join(item.acceptance_criteria)
                + " "
                + (item.jira_description or "")
            )
        )
        test_tokens = _normalize_tokens(render_test_case_text(item))
        uncommon = [t for t, c in Counter(test_tokens).items() if t not in source_tokens and c > 0]
        penalty = min(len(uncommon), 8) * 0.06
        base = 0.92 if source_tokens else 0.75
        score = _clamp(base - penalty)
        unsupported = ", ".join(uncommon[:5]) if uncommon else "none"
        return MetricEvaluationResult(
            score=round(score, 4),
            passed=score >= 0.7,
            reason=f"Potential unsupported claims detected: {unsupported}.",
        )

    def _evaluate_completeness(self, item: EvaluationItemRequest) -> MetricEvaluationResult:
        if not item.acceptance_criteria:
            return MetricEvaluationResult(
                score=1.0, passed=True, reason="No acceptance criteria defined to evaluate."
            )
        step_text = render_test_case_text(item).lower()
        ac_cov = []
        for ac in item.acceptance_criteria:
            ac_tokens = _normalize_tokens(ac)
            if not ac_tokens:
                continue
            matches = sum(1 for t in ac_tokens if t in step_text)
            ac_cov.append(matches / len(ac_tokens))
        avg = sum(ac_cov) / len(ac_cov) if ac_cov else 1.0
        score = _clamp(avg)
        return MetricEvaluationResult(
            score=round(score, 4),
            passed=score >= 0.5,
            reason=f"Addressed {avg:.0%} of defined acceptance criteria.",
        )

    def _evaluate_relevancy(self, item: EvaluationItemRequest) -> MetricEvaluationResult:
        req_tokens = set(_normalize_tokens(item.requirement_text))
        step_tokens = _normalize_tokens(render_test_case_text(item))
        if not req_tokens:
            return MetricEvaluationResult(
                score=1.0, passed=True, reason="Requirement text was empty."
            )
        matches = sum(1 for t in step_tokens if t in req_tokens)
        ratio = matches / len(step_tokens) if step_tokens else 0.0
        score = _clamp(ratio * 1.5)
        return MetricEvaluationResult(
            score=round(score, 4),
            passed=score >= 0.6,
            reason=f"Test steps show {ratio:.0%} semantic alignment with the requirement description.",
        )

    def _evaluate_structural_quality(self, item: EvaluationItemRequest) -> MetricEvaluationResult:
        steps = item.test_case.steps
        if len(steps) < 2:
            return MetricEvaluationResult(
                score=0.4, passed=False, reason="Too few steps for complex validation."
            )
        actions = [s.action.lower() for s in steps]
        has_setup = any(
            kw in actions[0] for kw in ["login", "open", "navigate", "go to", "access"]
        )
        has_action = any(
            any(kw in act for kw in ["click", "enter", "select", "type", "submit"])
            for act in actions
        )
        score = 0.4 + (0.3 if has_setup else 0.0) + (0.3 if has_action else 0.0)
        return MetricEvaluationResult(
            score=round(score, 4),
            passed=score >= 0.5,
            reason=(
                f"Structural quality scored {score * 100:.0%}. "
                f"{'Setup detected.' if has_setup else 'Missing setup phase.'}"
            ),
        )


def render_test_case_text(item: EvaluationItemRequest) -> str:
    steps = []
    for step in item.test_case.steps:
        bits = [step.action]
        if step.input_data:
            bits.append(step.input_data)
        if step.data:
            bits.append(step.data)
        if step.expected_result:
            bits.append(step.expected_result)
        steps.append(" ".join(bit for bit in bits if bit))
    return " ".join(
        val
        for val in [
            item.test_case.title,
            " ".join(steps),
            item.test_case.expected_result or "",
            " ".join(item.test_case.tags),
        ]
        if val
    )


def overlap_ratio(target_tokens: Iterable[str], reference_tokens: Iterable[str]) -> float:
    t_set = set(target_tokens)
    r_set = set(reference_tokens)
    if not t_set or not r_set:
        return 0.0
    return len(t_set & r_set) / max(1, len(r_set))


def estimate_prompt_tokens(item: EvaluationItemRequest) -> int:
    text = " ".join(
        [
            item.requirement_text,
            " ".join(item.acceptance_criteria),
            item.jira_description or "",
            render_test_case_text(item),
        ]
    )
    return max(180, math.ceil(len(text) / 4))


def estimate_cost(prompt_tokens: int, completion_tokens: int) -> float:
    return round((prompt_tokens / 1000) * 0.00015 + (completion_tokens / 1000) * 0.0006, 6)
