"""The rules that an admin writes for a template or a project. No LLM and no database."""

from __future__ import annotations

from collections.abc import Callable
from typing import Annotated, Any, Literal

from pydantic import BeforeValidator, TypeAdapter

from src.pipeline.requirement_scoring.rules import MAX_SCORE, summary
from src.pipeline.requirement_scoring.schemas import (
    PartScore,
    RequirementEvaluation,
    ScoreBreakdown,
)
from src.schemas import CamelModel

Text = Annotated[str, BeforeValidator(lambda value: "" if value is None else str(value))]
PARTS = {
    "title": "title",
    "description": "business_value",
    "businessValue": "business_value",
    "acceptanceCriteria": "acceptance_criteria",
    "constraints": "clarity_constraints",
}


class RuleCondition(CamelModel):
    field: str
    operator: str
    value: Text = ""


class ScoringRule(CamelModel):
    id: str
    name: str
    points: int
    enabled: bool = True
    condition: RuleCondition | None = None
    conditions: list[RuleCondition] | None = None
    logic_join: Literal["AND", "OR"] | None = None

    @property
    def tests(self) -> list[RuleCondition]:
        return self.conditions or ([self.condition] if self.condition else [])


RULES: TypeAdapter[list[ScoringRule]] = TypeAdapter(list[ScoringRule])


def _number(text: str) -> float | None:
    try:
        return float(text)
    except ValueError:
        return None


def _compare(value: float | None, target: str, test: Callable[[float, float], bool]) -> bool:
    limit = _number(target)
    return value is not None and limit is not None and test(value, limit)


def _matches(value: str | list[str], condition: RuleCondition) -> bool:
    target = condition.value.lower()
    if isinstance(value, list):
        items = [item.lower() for item in value if item.strip()]
        count = float(len(items))
        checks = {
            "equals": _compare(count, target, float.__eq__),
            "greaterThan": _compare(count, target, float.__gt__),
            "lessThan": _compare(count, target, float.__lt__),
            "contains": any(target in item for item in items),
            "isEmpty": not items,
            "isNotEmpty": bool(items),
        }
    else:
        text = value.lower()
        checks = {
            "equals": text == target,
            "greaterThan": _compare(_number(text), target, float.__gt__),
            "lessThan": _compare(_number(text), target, float.__lt__),
            "contains": target in text,
            "startsWith": text.startswith(target),
            "endsWith": text.endswith(target),
            "isEmpty": not text.strip(),
            "isNotEmpty": bool(text.strip()),
        }
    return checks.get(condition.operator, False)


def _fired(rule: ScoringRule, values: dict[str, Any]) -> bool:
    results = [_matches(values.get(test.field, ""), test) for test in rule.tests]
    return any(results) if rule.logic_join == "OR" else all(results)


def met_rules(
    rules: list[ScoringRule],
    title: str,
    business_value: str,
    criteria: list[str],
    constraints: list[str],
) -> list[ScoringRule]:
    values = {
        "title": title,
        "description": business_value,
        "businessValue": business_value,
        "acceptanceCriteria": criteria,
        "constraints": constraints,
    }
    return [rule for rule in rules if rule.enabled and rule.tests and _fired(rule, values)]


def total_points(met: list[ScoringRule]) -> int:
    return max(0, min(MAX_SCORE, sum(rule.points for rule in met)))


def evaluate_rules(
    rules: list[ScoringRule],
    title: str,
    business_value: str,
    criteria: list[str],
    constraints: list[str],
) -> RequirementEvaluation:
    active = [rule for rule in rules if rule.enabled and rule.tests]
    met = met_rules(rules, title, business_value, criteria, constraints)
    fired = {rule.id for rule in met}

    def part(name: str) -> PartScore:
        about = [rule for rule in active if PARTS.get(rule.tests[0].field) == name]
        missed = [rule.name for rule in about if rule.id not in fired]
        notes = f"Not met: {', '.join(missed)}" if missed else "All rules are met"
        return PartScore(
            score=sum(rule.points for rule in about if rule.id in fired),
            max=sum(rule.points for rule in about if rule.points > 0),
            notes=notes if about else "No rule checks this part",
        )

    return summary(
        total_points(met),
        ScoreBreakdown(
            title=part("title"),
            business_value=part("business_value"),
            acceptance_criteria=part("acceptance_criteria"),
            clarity_constraints=part("clarity_constraints"),
        ),
        [f'Rule "{rule.name}" not satisfied' for rule in active if rule.id not in fired],
    )
