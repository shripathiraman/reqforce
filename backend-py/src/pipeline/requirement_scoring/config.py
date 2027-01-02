"""The checks and AI settings that apply to a project. See docs/specs/quality-rules.md."""

from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass
from typing import Any
from uuid import UUID

from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.exceptions import ConflictError
from src.pipeline.requirement_scoring.configurable import RULES, ScoringRule
from src.pipeline.requirement_scoring.limits import ScoreLimits, load_limits
from src.platform.llm.agent import Prompt, load_prompt
from src.platform.project_config.models import ProjectScoringConfig
from src.platform.settings.llm import load_llm_settings
from src.workspace.templates.models import ScoringTemplate

SCORING_PROMPT = "requirement_scoring_system"
RULE_SET_INTRODUCTION = (
    "This project also has the instructions below. Use what they say about its domain. "
    "Where they differ from the above on the adjustment or the format, the above wins."
)


@dataclass(frozen=True)
class ProjectRules:
    # From the company standard to the rule set of the project
    chain: list[ScoringTemplate]
    rules: list[ScoringRule]


@dataclass(frozen=True)
class ScoringConfig:
    rules: list[ScoringRule]
    # The checks and their version, for the record of each result
    version: str
    # The name of the rule set, or of the company standard
    rule_set: str
    # What the rule set says about its projects, or "" for the company standard alone
    about: str
    prompt: Prompt
    limits: ScoreLimits
    # In percent. If the AI is less sure, a person decides.
    confidence_limit: int


def _objects(stored: Any) -> list[dict[str, Any]]:
    """The JSON columns below always hold a list, though their type also allows an object."""
    return stored if isinstance(stored, list) else []


def merged_rules(chain: Iterable[ScoringTemplate]) -> list[dict[str, Any]]:
    """A later template's rule replaces an earlier one with the same ID."""
    return [*{rule["id"]: rule for t in chain for rule in _objects(t.rules)}.values()]


def read_rules(stored: Any, owner: str) -> list[ScoringRule]:
    try:
        return RULES.validate_python(stored)
    except ValidationError as error:
        raise ConflictError(f"The scoring rules of {owner} cannot be read.") from error


async def company_standard(db: AsyncSession) -> ScoringTemplate:
    standard = await db.scalar(select(ScoringTemplate).where(ScoringTemplate.is_standard))
    if standard is None:
        raise ConflictError("There is no company standard. Run the database migrations.")
    return standard


async def template_chain(
    db: AsyncSession, standard: ScoringTemplate, template_id: UUID | None
) -> list[ScoringTemplate]:
    """From the company standard, which every template builds on, to the template itself."""
    chain: list[ScoringTemplate] = []
    next_id = template_id
    while next_id and next_id not in {standard.id, *(template.id for template in chain)}:
        template = await db.get(ScoringTemplate, next_id)
        if template is None:
            break
        chain.insert(0, template)
        next_id = template.parent_template_id
    return [standard, *chain]


async def load_project_rules(db: AsyncSession, project_id: UUID) -> ProjectRules:
    rule_set_id = await db.scalar(
        select(ProjectScoringConfig.template_id)
        .where(ProjectScoringConfig.project_id == project_id, ProjectScoringConfig.is_active)
        .order_by(ProjectScoringConfig.updated_at.desc())
        .limit(1)
    )
    chain = await template_chain(db, await company_standard(db), rule_set_id)
    return ProjectRules(chain, read_rules(merged_rules(chain), "this project"))


def about_projects(chain: list[ScoringTemplate]) -> str:
    """What the rule set says about its projects. The company standard alone says nothing."""
    return chain[-1].llm_prompt_base if len(chain) > 1 else ""


async def _prompt(chain: list[ScoringTemplate]) -> Prompt:
    """The common one, with what the rule set adds to it."""
    common = await load_prompt(SCORING_PROMPT)
    if len(chain) == 1:
        return common
    rule_set = chain[-1]
    added = rule_set.llm_prompt_base
    if not added.strip():
        return common
    return Prompt(
        f"rule set: {rule_set.name}",
        f"{common.text}\n\n{RULE_SET_INTRODUCTION}\n\n{added}",
        f"{rule_set.version}, {common.name} {common.version}",
    )


async def load_scoring_config(db: AsyncSession, project_id: UUID) -> ScoringConfig:
    project = await load_project_rules(db, project_id)
    ai = (await load_llm_settings(db)).requirement_scoring
    return ScoringConfig(
        rules=project.rules,
        version=", ".join(f"{template.name} {template.version}" for template in project.chain),
        rule_set=project.chain[-1].name,
        about=about_projects(project.chain),
        prompt=await _prompt(project.chain),
        limits=await load_limits(db),
        confidence_limit=ai.confidence_limit,
    )
