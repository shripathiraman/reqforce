"""The checks of a rule set. No LLM and no database. See docs/specs/quality-rules.md."""

from __future__ import annotations

import math
import re
from collections.abc import Callable
from typing import Annotated, Any, Literal

from pydantic import BeforeValidator, TypeAdapter

from src.pipeline.requirement_scoring.schemas import (
    MAX_SCORE,
    CheckResult,
    PartScore,
    RequirementEvaluation,
    ScoreBreakdown,
    Strategy,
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
    enabled: bool = True
    must_have: bool = False
    condition: RuleCondition | None = None
    conditions: list[RuleCondition] | None = None
    logic_join: Literal["AND", "OR"] | None = None

    @property
    def tests(self) -> list[RuleCondition]:
        return self.conditions or ([self.condition] if self.condition else [])


RULES: TypeAdapter[list[ScoringRule]] = TypeAdapter(list[ScoringRule])

FIELDS = {
    "title": "title",
    "description": "description",
    "businessValue": "description",
    "acceptanceCriteria": "acceptance criteria",
    "constraints": "constraints",
}
OPERATORS = {
    "equals": "is",
    "greaterThan": "is more than",
    "lessThan": "is less than",
    "contains": "contains",
    "startsWith": "starts with",
    "endsWith": "ends with",
    "isEmpty": "is empty",
    "isNotEmpty": "is filled in",
}
LISTS = ("acceptanceCriteria", "constraints")
COUNTS = ("equals", "greaterThan", "lessThan")


def _in_words(test: RuleCondition) -> str:
    field = FIELDS.get(test.field, test.field)
    if test.field in LISTS and test.operator in COUNTS:
        field = f"number of {field}"
    operator = OPERATORS.get(test.operator, test.operator)
    if test.operator in ("isEmpty", "isNotEmpty"):
        return f"{field} {operator}"
    value = test.value if test.operator in COUNTS else f'"{test.value}"'
    return f"{field} {operator} {value}"


def describe(rule: ScoringRule) -> str:
    """What the rule looks for, for the model that rewrites the story."""
    return f" {rule.logic_join.lower() if rule.logic_join else 'and'} ".join(
        _in_words(test) for test in rule.tests
    )


def _number(text: str) -> float | None:
    try:
        return float(text)
    except ValueError:
        return None


def _compare(value: float | None, target: str, test: Callable[[float, float], bool]) -> bool:
    limit = _number(target)
    return value is not None and limit is not None and test(value, limit)


# Only Latin letters mark where a word begins and ends. Chinese, for one, puts no spaces.
LETTER = "[a-zà-öø-ÿ]"


def _mentions(text: str, words: str) -> bool:
    """`words` from the start of a word, so that "encrypt" finds "encrypted".

    A single word of up to 3 letters has to be the whole word, or its plural: "min" is not
    "minor". Both texts are lower case.
    """
    pattern = re.escape(words)
    if re.match(LETTER, words):
        pattern = f"(?<!{LETTER}){pattern}"
    if len(words) <= 3 and re.fullmatch(f"{LETTER}+", words):
        pattern += f"(?=s?(?!{LETTER}))"
    return re.search(pattern, text) is not None


def _matches(value: str | list[str], condition: RuleCondition) -> bool:
    target = condition.value.lower()
    if isinstance(value, list):
        items = [item.lower() for item in value if item.strip()]
        count = float(len(items))
        checks = {
            "equals": _compare(count, target, float.__eq__),
            "greaterThan": _compare(count, target, float.__gt__),
            "lessThan": _compare(count, target, float.__lt__),
            "contains": any(_mentions(item, target) for item in items),
            "isEmpty": not items,
            "isNotEmpty": bool(items),
        }
    else:
        text = value.lower()
        checks = {
            "equals": text == target,
            "greaterThan": _compare(_number(text), target, float.__gt__),
            "lessThan": _compare(_number(text), target, float.__lt__),
            "contains": _mentions(text, target),
            "startsWith": text.startswith(target),
            "endsWith": text.endswith(target),
            "isEmpty": not text.strip(),
            "isNotEmpty": bool(text.strip()),
        }
    return checks.get(condition.operator, False)


def _fired(rule: ScoringRule, values: dict[str, Any]) -> bool:
    results = [_matches(values.get(test.field, ""), test) for test in rule.tests]
    return any(results) if rule.logic_join == "OR" else all(results)


def active_rules(rules: list[ScoringRule]) -> list[ScoringRule]:
    return [rule for rule in rules if rule.enabled and rule.tests]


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
    return [rule for rule in active_rules(rules) if _fired(rule, values)]


def rules_score(met: int, total: int) -> int:
    """0 to 9. Every check counts the same, and half rounds up."""
    return math.floor(MAX_SCORE * met / total + 0.5) if total else 0


def evaluate_rules(
    rules: list[ScoringRule],
    title: str,
    business_value: str,
    criteria: list[str],
    constraints: list[str],
) -> RequirementEvaluation:
    active = active_rules(rules)
    met = {rule.id for rule in met_rules(rules, title, business_value, criteria, constraints)}

    def part(name: str) -> PartScore:
        about = [rule for rule in active if PARTS.get(rule.tests[0].field) == name]
        missed = [rule.name for rule in about if rule.id not in met]
        notes = f"Not met: {', '.join(missed)}" if missed else "All checks are met"
        return PartScore(
            score=len(about) - len(missed),
            max=len(about),
            notes=notes if about else "No check looks at this part",
        )

    needed = [rule.name for rule in active if rule.must_have and rule.id not in met]
    evaluation = summary(
        rules_score(len(met), len(active)),
        ScoreBreakdown(
            title=part("title"),
            business_value=part("business_value"),
            acceptance_criteria=part("acceptance_criteria"),
            clarity_constraints=part("clarity_constraints"),
        ),
        [f"Not met: {rule.name}" for rule in active if rule.id not in met],
    )
    evaluation.checks = [
        CheckResult(name=rule.name, met=rule.id in met, must_have=rule.must_have)
        for rule in active
    ]
    if needed:
        evaluation.hitl_required = True
        evaluation.hitl_reason = f"Must have, but not met: {', '.join(needed)}"
    return evaluation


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
    part = PartScore(score=0, max=0, notes="Could not evaluate")
    return RequirementEvaluation(
        total_score=0,
        total_pct=0,
        breakdown=ScoreBreakdown(
            title=part, business_value=part, acceptance_criteria=part, clarity_constraints=part
        ),
        improvements=[],
    )
