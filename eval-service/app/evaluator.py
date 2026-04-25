from __future__ import annotations

import asyncio
import math
import os
import re
import time
from collections import Counter
from dataclasses import dataclass
from typing import Iterable

from .schemas import (
    BatchEvaluationMetadata,
    BatchEvaluationRequest,
    BatchEvaluationResponse,
    EvaluationItemRequest,
    EvaluationResult,
    MetricEvaluationResult,
    SingleEvaluationRequest,
    SingleEvaluationResponse,
)

STOP_WORDS = {
    "a",
    "an",
    "and",
    "are",
    "as",
    "at",
    "be",
    "by",
    "for",
    "from",
    "in",
    "is",
    "it",
    "of",
    "on",
    "or",
    "that",
    "the",
    "to",
    "with",
    "user",
    "system",
    "should",
    "then",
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
    def __init__(self) -> None:
        self._deepeval_enabled = os.getenv("DEEPEVAL_ENABLED", "false").lower() == "true"
        self._openai_model = os.getenv("DEEPEVAL_MODEL", "gpt-4o-mini")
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

    async def evaluate_single(self, request: SingleEvaluationRequest) -> SingleEvaluationResponse:
        result = await self._evaluate_item(request)
        return SingleEvaluationResponse(**result.model_dump())

    async def evaluate_batch(self, request: BatchEvaluationRequest) -> BatchEvaluationResponse:
        started = time.perf_counter()
        semaphore = asyncio.Semaphore(request.concurrency)

        async def _wrapped(item: EvaluationItemRequest) -> EvaluationResult:
            async with semaphore:
                if request.metric_names:
                    item = item.model_copy(update={"metric_names": request.metric_names})
                return await self._evaluate_item(item)

        raw = await asyncio.gather(*[_wrapped(item) for item in request.items], return_exceptions=True)
        results = [r for r in raw if isinstance(r, EvaluationResult)]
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
                timestamp=time_to_datetime(),
                engine=self.engine_name,
            ),
        )

    async def _evaluate_item(self, item: EvaluationItemRequest) -> EvaluationResult:
        started = time.perf_counter()
        metrics = {}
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

        scores = [metric.score for metric in metrics.values()] or [0.0]
        overall_score = round(sum(scores) / len(scores), 4)
        passed = all(metric.passed for metric in metrics.values())
        duration_ms = int((time.perf_counter() - started) * 1000)
        prompt_tokens = estimate_prompt_tokens(item)
        completion_tokens = 140 * len(metrics)
        cost_euro = estimate_cost(prompt_tokens, completion_tokens)

        return EvaluationResult(
            test_case_id=item.test_case.test_case_id,
            metrics=metrics,
            overall_score=overall_score,
            passed=passed,
            cost_euro=cost_euro,
            eval_duration_ms=duration_ms,
            model_used=self.model_name,
            prompt_tokens=prompt_tokens,
            completion_tokens=completion_tokens,
            engine=self.engine_name,
        )

    def _evaluate_correctness(self, item: EvaluationItemRequest) -> MetricEvaluationResult:
        requirement_tokens = _normalize_tokens(item.requirement_text)
        acceptance_tokens = _normalize_tokens(" ".join(item.acceptance_criteria))
        step_tokens = _normalize_tokens(render_test_case_text(item))

        requirement_overlap = overlap_ratio(step_tokens, requirement_tokens)
        acceptance_overlap = overlap_ratio(step_tokens, acceptance_tokens) if acceptance_tokens else requirement_overlap
        step_count_bonus = min(len(item.test_case.steps), 6) / 10
        expected_result_bonus = 0.08 if item.test_case.expected_result else 0.0
        score = _clamp((requirement_overlap * 0.5) + (acceptance_overlap * 0.3) + step_count_bonus + expected_result_bonus)
        reason = (
            f"Requirement coverage {requirement_overlap:.0%} and acceptance criteria coverage {acceptance_overlap:.0%}. "
            f"{len(item.test_case.steps)} step(s) were provided."
        )
        return MetricEvaluationResult(score=round(score, 4), passed=score >= 0.6, reason=reason)

    def _evaluate_faithfulness(self, item: EvaluationItemRequest) -> MetricEvaluationResult:
        source_tokens = set(_normalize_tokens(item.requirement_text + " " + " ".join(item.acceptance_criteria) + " " + (item.jira_description or "")))
        test_tokens = _normalize_tokens(render_test_case_text(item))
        uncommon_tokens = [token for token, count in Counter(test_tokens).items() if token not in source_tokens and count > 0]
        penalty = min(len(uncommon_tokens), 8) * 0.06
        base_score = 0.92 if source_tokens else 0.75
        score = _clamp(base_score - penalty)
        unsupported = ", ".join(uncommon_tokens[:5]) if uncommon_tokens else "none"
        reason = f"Potential unsupported claims detected: {unsupported}."
        return MetricEvaluationResult(score=round(score, 4), passed=score >= 0.7, reason=reason)

    def _evaluate_completeness(self, item: EvaluationItemRequest) -> MetricEvaluationResult:
        if not item.acceptance_criteria:
            return MetricEvaluationResult(score=1.0, passed=True, reason="No acceptance criteria defined to evaluate.")
        
        step_text = render_test_case_text(item).lower()
        ac_coverage = []
        for ac in item.acceptance_criteria:
            ac_tokens = _normalize_tokens(ac)
            if not ac_tokens:
                continue
            matches = sum(1 for token in ac_tokens if token in step_text)
            ac_coverage.append(matches / len(ac_tokens))
        
        avg_coverage = sum(ac_coverage) / len(ac_coverage) if ac_coverage else 1.0
        score = _clamp(avg_coverage)
        passed = score >= 0.5
        reason = f"Addressed {avg_coverage:.0%} of defined acceptance criteria."
        return MetricEvaluationResult(score=round(score, 4), passed=passed, reason=reason)

    def _evaluate_relevancy(self, item: EvaluationItemRequest) -> MetricEvaluationResult:
        req_tokens = set(_normalize_tokens(item.requirement_text))
        step_tokens = _normalize_tokens(render_test_case_text(item))
        if not req_tokens:
            return MetricEvaluationResult(score=1.0, passed=True, reason="Requirement text was empty.")
        
        matches = sum(1 for token in step_tokens if token in req_tokens)
        ratio = matches / len(step_tokens) if step_tokens else 0.0
        score = _clamp(ratio * 1.5) # Boosted ratio for relevancy
        passed = score >= 0.6
        reason = f"Test steps show {ratio:.0%} semantic alignment with the requirement description."
        return MetricEvaluationResult(score=round(score, 4), passed=passed, reason=reason)

    def _evaluate_structural_quality(self, item: EvaluationItemRequest) -> MetricEvaluationResult:
        steps = item.test_case.steps
        if len(steps) < 2:
            return MetricEvaluationResult(score=0.4, passed=False, reason="Too few steps for complex validation.")
        
        # Check for logical keywords in order
        step_actions = [s.action.lower() for s in steps]
        has_setup = any(kw in step_actions[0] for kw in ["login", "open", "navigate", "go to", "access"])
        has_action = any(any(kw in act for kw in ["click", "enter", "select", "type", "submit"]) for act in step_actions)
        
        score = 0.4
        if has_setup: score += 0.3
        if has_action: score += 0.3
        
        passed = score >= 0.5
        reason = f"Structural quality scored {score*100:.0%}. {'Setup detected.' if has_setup else 'Missing setup phase.'}"
        return MetricEvaluationResult(score=round(score, 4), passed=passed, reason=reason)


def time_to_datetime():
    from datetime import datetime, timezone

    return datetime.now(timezone.utc)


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
        value
        for value in [
            item.test_case.title,
            " ".join(steps),
            item.test_case.expected_result or "",
            " ".join(item.test_case.tags),
        ]
        if value
    )


def overlap_ratio(target_tokens: Iterable[str], reference_tokens: Iterable[str]) -> float:
    target_set = set(target_tokens)
    reference_set = set(reference_tokens)
    if not target_set or not reference_set:
        return 0.0
    return len(target_set & reference_set) / max(1, len(reference_set))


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
    input_cost = (prompt_tokens / 1000) * 0.00015
    output_cost = (completion_tokens / 1000) * 0.0006
    return round(input_cost + output_cost, 6)
