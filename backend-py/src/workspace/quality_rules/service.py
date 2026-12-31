"""The company standard, the rule sets and their projects. See docs/specs/quality-rules.md."""

from __future__ import annotations

from collections.abc import Iterable
from typing import Any
from uuid import UUID

from sqlalchemy import ColumnElement, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.exceptions import ConflictError, NotFoundError
from src.identity.security import CurrentUser
from src.pipeline.jira.client import description_text
from src.pipeline.jira.models import JiraProject, JiraTicket
from src.pipeline.requirement_scoring.config import (
    ProjectRules,
    company_standard,
    load_project_rules,
    merged_rules,
    read_rules,
    template_chain,
)
from src.pipeline.requirement_scoring.configurable import (
    RULES,
    ScoringRule,
    evaluate_rules,
)
from src.pipeline.requirement_scoring.service import requirement_lists
from src.platform.project_config.models import ProjectScoringConfig
from src.platform.project_config.service import follow_template
from src.workspace.quality_rules.schemas import (
    Check,
    CreateRuleSet,
    Outcome,
    Preview,
    PreviewRequest,
    PreviewTicket,
    QualityRules,
    RuleProject,
    RuleSet,
    SaveRuleSet,
    SaveStandard,
    StoredCheck,
)
from src.workspace.templates.models import ScoringTemplate

PREVIEW_TICKETS = 10


def _stored(checks: Iterable[Check]) -> list[dict[str, Any]]:
    return [check.model_dump(by_alias=True, exclude_none=True) for check in checks]


def _rule_set(template: ScoringTemplate, own: list[ScoringTemplate]) -> RuleSet:
    """`own` are the template and its parents, without the company standard."""
    rules = read_rules(merged_rules(own), f'"{template.name}"')
    return RuleSet(
        id=template.id,
        name=template.name,
        checks=[
            StoredCheck(
                id=rule.id,
                name=rule.name,
                enabled=rule.enabled,
                must_have=rule.must_have,
                conditions=rule.tests,
                logic_join=rule.logic_join,
            )
            for rule in rules
        ],
        version=template.version,
        updated_at=template.updated_at,
    )


async def _projects(db: AsyncSession, visible: ColumnElement[bool]) -> list[RuleProject]:
    latest = (
        select(ProjectScoringConfig)
        .where(ProjectScoringConfig.is_active)
        .distinct(ProjectScoringConfig.project_id)
        .order_by(ProjectScoringConfig.project_id, ProjectScoringConfig.updated_at.desc())
        .subquery()
    )
    rows = await db.execute(
        select(
            JiraProject.id,
            JiraProject.project_key,
            JiraProject.project_name,
            # None for the standard, and for a template that does not exist any more
            ScoringTemplate.id.label("rule_set_id"),
            latest.c.rule_overrides,
        )
        .outerjoin(latest, latest.c.project_id == JiraProject.id)
        .outerjoin(
            ScoringTemplate,
            (ScoringTemplate.id == latest.c.template_id) & ~ScoringTemplate.is_standard,
        )
        .where(visible)
        .order_by(JiraProject.project_key)
    )
    return [
        RuleProject(
            id=row.id,
            key=row.project_key,
            name=row.project_name,
            rule_set_id=row.rule_set_id,
            has_own_checks=row.rule_overrides is not None,
        )
        for row in rows
    ]


async def read_all(db: AsyncSession, visible: ColumnElement[bool]) -> QualityRules:
    standard = await company_standard(db)
    others = await db.scalars(
        select(ScoringTemplate)
        .where(~ScoringTemplate.is_standard)
        .order_by(func.lower(ScoringTemplate.name))
    )
    return QualityRules(
        standard=_rule_set(standard, [standard]),
        rule_sets=[
            _rule_set(template, (await template_chain(db, standard, template.id))[1:])
            for template in others.all()
        ],
        projects=await _projects(db, visible),
    )


def _lock_version(template: ScoringTemplate, version: int) -> None:
    if template.version != version:
        raise ConflictError(
            "Someone else changed these checks in the meantime. "
            "Close this and open it again to see their version."
        )
    template.version += 1


async def _find_rule_set(db: AsyncSession, rule_set_id: UUID) -> ScoringTemplate:
    found: ScoringTemplate | None = await db.scalar(
        select(ScoringTemplate)
        .where(ScoringTemplate.id == rule_set_id, ~ScoringTemplate.is_standard)
        .with_for_update()
    )
    if found is None:
        raise NotFoundError("Rule set not found")
    return found


async def _require_free_name(db: AsyncSession, name: str, own_id: UUID | None = None) -> None:
    query = select(ScoringTemplate.name).where(func.lower(ScoringTemplate.name) == name.lower())
    if own_id:
        query = query.where(ScoringTemplate.id != own_id)
    taken = await db.scalar(query)
    if taken:
        raise ConflictError(f'There is already a rule set with the name "{taken}".')


async def _require_projects(db: AsyncSession, project_ids: set[UUID]) -> None:
    found = await db.scalar(
        select(func.count()).select_from(JiraProject).where(JiraProject.id.in_(project_ids))
    )
    if found != len(project_ids):
        raise NotFoundError("One of the projects does not exist any more")


async def _users_of(db: AsyncSession, template_id: UUID) -> set[UUID]:
    return set(
        await db.scalars(
            select(ProjectScoringConfig.project_id).where(
                ProjectScoringConfig.template_id == template_id
            )
        )
    )


async def _give_projects(
    db: AsyncSession, template: ScoringTemplate, project_ids: set[UUID], user: CurrentUser
) -> None:
    """The template gets exactly these projects. One that it had keeps its own checks, if any."""
    await _require_projects(db, project_ids)
    current = await _users_of(db, template.id)
    for project_id in project_ids - current:
        await follow_template(db, project_id, template, user)
    standard = await company_standard(db)
    for project_id in current - project_ids:
        await follow_template(db, project_id, standard, user)


async def _read_one(db: AsyncSession, template: ScoringTemplate) -> RuleSet:
    await db.refresh(template)
    return _rule_set(template, [template])


async def save_standard(db: AsyncSession, dto: SaveStandard) -> RuleSet:
    standard = await company_standard(db)
    await db.refresh(standard, with_for_update=True)
    _lock_version(standard, dto.version)
    standard.rules = _stored(dto.checks)
    await db.commit()
    return await _read_one(db, standard)


async def create_rule_set(db: AsyncSession, dto: CreateRuleSet, user: CurrentUser) -> RuleSet:
    await _require_free_name(db, dto.name)
    source = await db.get(ScoringTemplate, dto.copy_of) if dto.copy_of else None
    template = ScoringTemplate(
        name=dto.name,
        rules=_stored(dto.checks),
        parent_template_id=(await company_standard(db)).id,
        llm_prompt_base=source.llm_prompt_base if source else "",
        llm_instruction_tags=source.llm_instruction_tags if source else [],
        created_by=user.user_id,
        tenant_id=UUID(user.tenant_id),
    )
    db.add(template)
    await db.flush()
    await _give_projects(db, template, dto.project_ids, user)
    await db.commit()
    return await _read_one(db, template)


async def save_rule_set(
    db: AsyncSession, rule_set_id: UUID, dto: SaveRuleSet, user: CurrentUser
) -> RuleSet:
    template = await _find_rule_set(db, rule_set_id)
    _lock_version(template, dto.version)
    await _require_free_name(db, dto.name, template.id)
    template.name = dto.name
    # The page showed the checks of older parents too, so they are all in `checks`
    template.rules = _stored(dto.checks)
    template.parent_template_id = (await company_standard(db)).id
    await _give_projects(db, template, dto.project_ids, user)
    await db.commit()
    return await _read_one(db, template)


async def delete_rule_set(db: AsyncSession, rule_set_id: UUID, user: CurrentUser) -> None:
    template = await _find_rule_set(db, rule_set_id)
    await _give_projects(db, template, set(), user)
    await db.delete(template)
    await db.commit()


async def assign_project(
    db: AsyncSession, project_id: UUID, rule_set_id: UUID | None, user: CurrentUser
) -> None:
    await _require_projects(db, {project_id})
    template = (
        await _find_rule_set(db, rule_set_id) if rule_set_id else await company_standard(db)
    )
    await follow_template(db, project_id, template, user)
    await db.commit()


def _outcome(ticket: JiraTicket, project: ProjectRules, rules: list[ScoringRule]) -> Outcome:
    result = evaluate_rules(
        rules, ticket.summary, description_text(ticket.description), *requirement_lists(ticket)
    )
    checks = result.checks or []
    return Outcome(
        met=sum(check.met for check in checks),
        total=len(checks),
        score=result.total_score,
        next=project.next_status(result.total_score, bool(result.hitl_required)),
    )


async def preview(
    db: AsyncSession, dto: PreviewRequest, visible: ColumnElement[bool]
) -> Preview:
    if dto.standard:
        affected = {p.id for p in await _projects(db, visible) if not p.has_own_checks}
    else:
        affected = dto.project_ids
    tickets = await db.scalars(
        select(JiraTicket)
        .where(JiraTicket.project_id.in_(affected), JiraTicket.requirement_score.is_not(None))
        .order_by(JiraTicket.requirement_scored_at.desc().nulls_last(), JiraTicket.jira_key)
        .limit(PREVIEW_TICKETS)
    )
    changed = _stored(dto.checks)
    projects: dict[UUID, tuple[ProjectRules, list[ScoringRule]]] = {}
    results = []
    for ticket in tickets.all():
        if ticket.project_id not in projects:
            project = await load_project_rules(db, ticket.project_id)
            standard, *own = project.chain
            layers = (
                [*changed, *merged_rules(own)]
                if dto.standard
                else [*merged_rules([standard]), *changed]
            )
            after = RULES.validate_python([*{rule["id"]: rule for rule in layers}.values()])
            projects[ticket.project_id] = project, after
        project, after = projects[ticket.project_id]
        results.append(
            PreviewTicket(
                key=ticket.jira_key,
                title=ticket.summary,
                before=_outcome(ticket, project, project.rules),
                after=_outcome(ticket, project, after),
            )
        )
    return Preview(projects=len(affected), tickets=results)
