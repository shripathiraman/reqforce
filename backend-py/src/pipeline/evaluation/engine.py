"""Scores test cases by comparing their words with the requirement. No AI model is asked."""

from __future__ import annotations

import re
import time
from collections import Counter
from collections.abc import Callable, Iterable

from src.pipeline.evaluation.schemas import (
    EvaluationItemRequest,
    EvaluationItemResult,
    MetricEvaluationResult,
    MetricName,
)

MODEL = "heuristic-evaluator-v1"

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


def _evaluate_correctness(item: EvaluationItemRequest) -> MetricEvaluationResult:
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

def _evaluate_faithfulness(item: EvaluationItemRequest) -> MetricEvaluationResult:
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

def _evaluate_completeness(item: EvaluationItemRequest) -> MetricEvaluationResult:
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

def _evaluate_relevancy(item: EvaluationItemRequest) -> MetricEvaluationResult:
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

def _evaluate_structural_quality(item: EvaluationItemRequest) -> MetricEvaluationResult:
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


METRIC_FUNCTIONS: dict[MetricName, Callable[[EvaluationItemRequest], MetricEvaluationResult]] = {
    "correctness": _evaluate_correctness,
    "faithfulness": _evaluate_faithfulness,
    "completeness": _evaluate_completeness,
    "relevancy": _evaluate_relevancy,
    "structural_quality": _evaluate_structural_quality,
}


def evaluate(item: EvaluationItemRequest) -> EvaluationItemResult:
    started = time.perf_counter()
    metrics = {str(name): METRIC_FUNCTIONS[name](item) for name in item.metric_names}
    scores = [metric.score for metric in metrics.values()] or [0.0]
    return EvaluationItemResult(
        metrics=metrics,
        overall_score=round(sum(scores) / len(scores), 4),
        # A test case passes only if every metric passes
        passed=all(metric.passed for metric in metrics.values()),
        eval_duration_ms=int((time.perf_counter() - started) * 1000),
    )
