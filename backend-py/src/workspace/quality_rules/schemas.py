from __future__ import annotations

from typing import Annotated, Literal, Self
from uuid import UUID

from pydantic import AfterValidator, Field, StringConstraints, model_validator

from src.pipeline.jira.models import JiraTicketStatus
from src.pipeline.requirement_scoring.configurable import RuleCondition
from src.pipeline.requirement_scoring.limits import ScoreLimits
from src.schemas import CamelModel, UtcDatetime

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
WITHOUT_VALUE = {"isEmpty", "isNotEmpty"}
NUMERIC = {"greaterThan", "lessThan"}


class Condition(CamelModel):
    field: Literal["title", "description", "businessValue", "acceptanceCriteria", "constraints"]
    operator: Literal[
        "equals",
        "contains",
        "greaterThan",
        "lessThan",
        "startsWith",
        "endsWith",
        "isEmpty",
        "isNotEmpty",
    ]
    value: str = Field(default="", max_length=200)

    @model_validator(mode="after")
    def _value_fits(self) -> Self:
        if self.operator not in WITHOUT_VALUE and not self.value.strip():
            raise ValueError("Enter what to look for")
        if self.operator in NUMERIC:
            float(self.value)
        return self


class Check(CamelModel):
    id: str = Field(min_length=1, max_length=100)
    name: Name
    enabled: bool = True
    must_have: bool = False
    conditions: list[Condition] = Field(min_length=1, max_length=50)
    logic_join: Literal["AND", "OR"] | None = None


def _distinct(checks: list[Check]) -> list[Check]:
    if len({check.id for check in checks}) < len(checks):
        raise ValueError("Two checks have the same ID")
    return checks


Checks = Annotated[list[Check], Field(max_length=100), AfterValidator(_distinct)]
# What the AI should know about the projects of a rule set
Instructions = Annotated[str, Field(max_length=20_000)]


class SaveStandard(CamelModel):
    checks: Annotated[Checks, Field(min_length=1)]
    # The one that the person started from
    version: int


class CreateRuleSet(CamelModel):
    name: Name
    # Those on top of the company standard
    checks: Checks
    project_ids: set[UUID] = set()
    # If left out, those of `copy_of`
    instructions: Instructions | None = None
    copy_of: UUID | None = None


class SaveRuleSet(CamelModel):
    name: Name
    checks: Checks
    project_ids: set[UUID]
    # If left out, they stay
    instructions: Instructions | None = None
    version: int


class AssignProject(CamelModel):
    # None for the company standard
    rule_set_id: UUID | None


class PreviewRequest(CamelModel):
    checks: Checks
    # The checks are those of the standard, so every project that follows it is affected
    standard: bool = False
    project_ids: set[UUID] = set()


class StoredCheck(CamelModel):
    """As it is stored. An old check may break the limits above, and must still be shown."""

    id: str
    name: str
    enabled: bool
    must_have: bool
    conditions: list[RuleCondition]
    logic_join: Literal["AND", "OR"] | None


class RuleSet(CamelModel):
    id: UUID
    name: str
    checks: list[StoredCheck]
    # Empty for the company standard, which adds none
    instructions: str
    version: int
    updated_at: UtcDatetime


class RuleProject(CamelModel):
    id: UUID
    key: str
    name: str
    # None for the company standard
    rule_set_id: UUID | None


class QualityRules(CamelModel):
    standard: RuleSet
    rule_sets: list[RuleSet]
    projects: list[RuleProject]
    limits: ScoreLimits


class Outcome(CamelModel):
    met: int
    total: int
    score: int
    next: JiraTicketStatus


class PreviewTicket(CamelModel):
    key: str
    title: str
    before: Outcome
    after: Outcome


class Preview(CamelModel):
    projects: int
    tickets: list[PreviewTicket]
