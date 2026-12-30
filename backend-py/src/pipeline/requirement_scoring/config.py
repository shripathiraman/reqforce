"""The scoring config that applies to a project: its template, the parents, and its own changes."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any
from uuid import UUID

from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.exceptions import ConflictError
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
class ScoringConfig:
    rules: list[ScoringRule]
    # For the record of each result
    version: str
    prompt: Prompt
    rule_weight: float
    llm_weight: float
    blocker: int
    refinement: int
    confidence_limit: int
    llm_model: str | None
    llm_max_tokens: int


def _objects(stored: Any) -> list[dict[str, Any]]:
    """The JSON columns below always hold a list, though their type also allows an object."""
    return stored if isinstance(stored, list) else []


async def _template_chain(db: AsyncSession, template_id: UUID) -> list[ScoringTemplate]:
    """From the oldest parent to the template itself."""
    chain: list[ScoringTemplate] = []
    next_id: UUID | None = template_id
    while next_id and next_id not in {template.id for template in chain}:
        template = await db.get(ScoringTemplate, next_id)
        if template is None:
            break
        chain.insert(0, template)
        next_id = template.parent_template_id
    return chain


async def _prompt(own: ProjectScoringConfig, chain: list[ScoringTemplate]) -> Prompt:
    """The project's own prompt, or the common one with what the template adds to it."""
    if own.custom_prompt:
        return Prompt("project", own.custom_prompt, f"{own.updated_at:%Y-%m-%dT%H:%M:%S}")
    common = await load_prompt(SCORING_PROMPT)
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


async def load_scoring_config(db: AsyncSession, project_id: UUID) -> ScoringConfig | None:
    own = await db.scalar(
        select(ProjectScoringConfig)
        .where(ProjectScoringConfig.project_id == project_id, ProjectScoringConfig.is_active)
        .order_by(ProjectScoringConfig.updated_at.desc())
        .limit(1)
    )
    chain = await _template_chain(db, own.template_id) if own else []
    if own is None or not chain:
        return None
    version = await db.scalar(
        select(ScoringConfigVersion.id).where(
            ScoringConfigVersion.config_id == own.id, ScoringConfigVersion.is_current
        )
    )
    # A child's rule replaces the parent's rule with the same ID
    inherited = {rule["id"]: rule for template in chain for rule in _objects(template.rules)}
    stored: Any = own.rule_overrides if own.rule_overrides is not None else [*inherited.values()]
    try:
        rules = RULES.validate_python(stored)
    except ValidationError as error:
        raise ConflictError(
            "The scoring rules of this project cannot be read. "
            "An admin can save them again under Admin > Jira > Scoring."
        ) from error
    return ScoringConfig(
        rules=rules,
        version=f"config version {version}" if version else f"config {own.id}",
        prompt=await _prompt(own, chain),
        rule_weight=float(own.rule_engine_weight),
        llm_weight=float(own.llm_adjustment_weight),
        blocker=own.threshold_blocker,
        refinement=own.threshold_refinement,
        confidence_limit=own.llm_confidence_threshold,
        llm_model=own.llm_model,
        llm_max_tokens=own.llm_max_tokens,
    )
