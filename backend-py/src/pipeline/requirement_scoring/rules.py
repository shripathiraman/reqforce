"""The built-in rules: 0 to 9 points for how testable a requirement is. No LLM and no database."""

from __future__ import annotations

import re

from src.pipeline.requirement_scoring.schemas import (
    PartScore,
    RequirementEvaluation,
    ScoreBreakdown,
    Strategy,
)

MAX_SCORE = 9
# Raise it when a rule below changes, because each result records it
RULES_VERSION = 1

USER_STORY = re.compile(r"as\s+a\s+.+,?\s+i\s+want\s+.+,?\s+so\s+that\s+.+", re.IGNORECASE)
# One digit before the unit is enough. `\d+` would take minutes on a very long number.
MEASURABLE = re.compile(
    r"\d\s*(%|x|times|seconds?|ms|minutes?|hours?|days?|records?|users?|transactions?)"
    r"|reduce|increase|save|improve|faster|unblock",
    re.IGNORECASE,
)
TECHNICAL = re.compile(
    r"performance|security|scalability|compliance|sla|timeout|max|min|limit|must|only|restricted"
    r"|exclud|scope|deadline|<\s*\d|\d\s*ms|\d\s*s\b",
    re.IGNORECASE,
)


def _title(title: str) -> PartScore:
    if not title.strip():
        return PartScore(score=0, max=1, notes="Title is missing")
    if USER_STORY.search(title):
        return PartScore(score=1, max=1, notes='Follows "As a…I want…so that" format')
    return PartScore(
        score=0,
        max=1,
        notes="Does not follow user story format; missing role, action, or value clause",
    )


def _business_value(value: str) -> PartScore:
    if not value.strip():
        return PartScore(score=0, max=2, notes="Business value is missing")
    if MEASURABLE.search(value):
        return PartScore(score=2, max=2, notes="Business value is explicit and quantified")
    return PartScore(
        score=1, max=2, notes="Business value is stated but lacks quantifiable metrics"
    )


def _acceptance_criteria(criteria: list[str]) -> PartScore:
    count = len(criteria)
    if count == 0:
        return PartScore(score=0, max=3, notes="No acceptance criteria provided")
    if count >= 5:
        return PartScore(score=3, max=3, notes=f"{count} ACs — comprehensive coverage")
    if count >= 3:
        return PartScore(
            score=2, max=3, notes=f"{count} ACs — moderate coverage, consider edge/negative cases"
        )
    return PartScore(score=1, max=3, notes=f"{count} AC(s) — minimal; needs more scenarios")


def _constraints(constraints: list[str]) -> PartScore:
    if not constraints:
        return PartScore(score=0, max=3, notes="No constraints provided")
    technical = sum(1 for constraint in constraints if TECHNICAL.search(constraint))
    if technical >= 3:
        return PartScore(
            score=3, max=3, notes=f"{len(constraints)} constraints with clear technical details"
        )
    if technical or len(constraints) >= 2:
        return PartScore(
            score=2,
            max=3,
            notes=f"{len(constraints)} constraint(s) — some technical detail present",
        )
    return PartScore(score=1, max=3, notes="Constraints exist but lack technical specificity")


def evaluate(
    title: str, business_value: str, criteria: list[str], constraints: list[str]
) -> RequirementEvaluation:
    breakdown = ScoreBreakdown(
        title=_title(title),
        business_value=_business_value(business_value),
        acceptance_criteria=_acceptance_criteria([c for c in criteria if c.strip()]),
        clarity_constraints=_constraints([c for c in constraints if c.strip()]),
    )
    advice = (
        (
            breakdown.title,
            'Rewrite title using "As a [role], I want [action], so that [value]" format',
        ),
        (
            breakdown.business_value,
            "Quantify business value with measurable metrics (%, time saved, transaction count)",
        ),
        (
            breakdown.acceptance_criteria,
            "Add more acceptance criteria covering edge cases and negative scenarios",
        ),
        (
            breakdown.clarity_constraints,
            "Define technical constraints: performance targets, security scope, data limits",
        ),
    )
    return summary(
        sum(part.score for part, _ in advice),
        breakdown,
        [text for part, text in advice if part.score < part.max],
    )


def percent(score: int) -> int:
    return round(score / MAX_SCORE * 100)


def strategy(score: int) -> Strategy:
    return "READY" if score >= 8 else "QUICK_FIX" if score >= 5 else "MAJOR_REVISION"


def summary(
    total: int, breakdown: ScoreBreakdown, improvements: list[str]
) -> RequirementEvaluation:
    return RequirementEvaluation(
        total_score=total,
        total_pct=percent(total),
        breakdown=breakdown,
        improvements=improvements,
        rules_score=total,
        improvement_strategy=strategy(total),
    )


def not_evaluated() -> RequirementEvaluation:
    def part(maximum: int) -> PartScore:
        return PartScore(score=0, max=maximum, notes="Could not evaluate")

    return RequirementEvaluation(
        total_score=0,
        total_pct=0,
        breakdown=ScoreBreakdown(
            title=part(1),
            business_value=part(2),
            acceptance_criteria=part(3),
            clarity_constraints=part(3),
        ),
        improvements=[],
    )
