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
from src.pipeline.jira.models import JiraTicketStatus
from src.pipeline.requirement_scoring.configurable import RULES, ScoringRule
from src.platform.llm.agent import Prompt, load_prompt
from src.platform.project_config.models import ProjectScoringConfig, ScoringConfigVersion
from src.workspace.templates.models import ScoringTemplate

SCORING_PROMPT = "requirement_scoring_system"
TEMPLATE_INTRODUCTION = (
    "This project also has the instructions below. Use what they say about its domain. "
    "Where they differ from the above on the adjustment or the format, the above wins."
)


@dataclass(frozen=True)
class ProjectRules:
    """What applies to a project. `own` is None if nobody chose anything for it."""

    own: ProjectScoringConfig | None
    # From the company standard to the rule set of the project
    chain: list[ScoringTemplate]
    rules: list[ScoringRule]

    def next_status(self, score: int, needs_person: bool) -> JiraTicketStatus:
        blocker, refinement = (
            (self.own.threshold_blocker, self.own.threshold_refinement) if self.own else (3, 7)
        )
        if needs_person or blocker < score <= refinement:
            return JiraTicketStatus.REVIEW_REQUIRED
        if score > refinement:
            return JiraTicketStatus.GENERATION_QUEUED
        return JiraTicketStatus.REJECTED


@dataclass(frozen=True)
class ScoringConfig:
    project: ProjectRules
    # For the record of each result
    version: str
    prompt: Prompt
    rule_weight: float = 0.5
    llm_weight: float = 0.5
    confidence_limit: int = 70
    # None for the settings of the workflow
    llm_model: str | None = None
    llm_max_tokens: int | None = None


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
    own = await db.scalar(
        select(ProjectScoringConfig)
        .where(ProjectScoringConfig.project_id == project_id, ProjectScoringConfig.is_active)
        .order_by(ProjectScoringConfig.updated_at.desc())
        .limit(1)
    )
    chain = await template_chain(db, await company_standard(db), own.template_id if own else None)
    stored: Any = own.rule_overrides if own else None
    rules = read_rules(merged_rules(chain) if stored is None else stored, "this project")
    return ProjectRules(own, chain, rules)


async def _prompt(own: ProjectScoringConfig | None, chain: list[ScoringTemplate]) -> Prompt:
    """The project's own prompt, or the common one with what the rule set adds to it."""
    if own and own.custom_prompt:
        return Prompt("project", own.custom_prompt, f"{own.updated_at:%Y-%m-%dT%H:%M:%S}")
    common = await load_prompt(SCORING_PROMPT)
    if own is None:
        return common
    added = await _template_prompt(own, chain)
    version = f"{added.version}, {common.name} {common.version}"
    if not added.text.strip():
        return Prompt(added.name, common.text, version)
    return Prompt(added.name, f"{common.text}\n\n{TEMPLATE_INTRODUCTION}\n\n{added.text}", version)


async def _template_prompt(own: ProjectScoringConfig, chain: list[ScoringTemplate]) -> Prompt:
    template = chain[-1]
    if template.langfuse_prompt_name:
        prompt = await load_prompt(template.langfuse_prompt_name)
        if prompt.text:
            return prompt
    tags = {tag["id"]: tag for t in chain for tag in _objects(t.llm_instruction_tags)}
    chosen: Any = own.prompt_override_tags or []
    additions = [tag["promptAddition"] for key, tag in tags.items() if key in chosen]
    return Prompt(
        f"template: {template.name}",
        "\n\n".join([template.llm_prompt_base, *additions]),
        str(template.version),
    )


async def load_scoring_config(db: AsyncSession, project_id: UUID) -> ScoringConfig:
    project = await load_project_rules(db, project_id)
    own = project.own
    prompt = await _prompt(own, project.chain)
    names = ", ".join(f"{template.name} {template.version}" for template in project.chain)
    if own is None:
        return ScoringConfig(project, names, prompt)
    saved = await db.scalar(
        select(ScoringConfigVersion.id).where(
            ScoringConfigVersion.config_id == own.id, ScoringConfigVersion.is_current
        )
    )
    version = f"config version {saved}" if saved else f"config {own.id}"
    return ScoringConfig(
        project=project,
        # A project with its own rules does not use those of the templates
        version=version if own.rule_overrides is not None else f"{version}, {names}",
        prompt=prompt,
        rule_weight=float(own.rule_engine_weight),
        llm_weight=float(own.llm_adjustment_weight),
        confidence_limit=own.llm_confidence_threshold,
        llm_model=own.llm_model,
        llm_max_tokens=own.llm_max_tokens,
    )
