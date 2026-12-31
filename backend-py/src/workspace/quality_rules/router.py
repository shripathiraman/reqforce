from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, status

from src.dependencies import Db, Lead, User
from src.pipeline.jira.dependencies import ProjectFilter
from src.pipeline.requirement_scoring.limits import ScoreLimits
from src.workspace.quality_rules import service
from src.workspace.quality_rules.schemas import (
    AssignProject,
    CreateRuleSet,
    Preview,
    PreviewRequest,
    QualityRules,
    RuleSet,
    SaveRuleSet,
    SaveStandard,
)

router = APIRouter(prefix="/quality-rules", tags=["quality-rules"])


@router.get("")
async def read_quality_rules(_user: User, visible: ProjectFilter, db: Db) -> QualityRules:
    return await service.read_all(db, visible)


@router.put("/standard")
async def put_standard(dto: SaveStandard, _lead: Lead, db: Db) -> RuleSet:
    return await service.save_standard(db, dto)


@router.put("/limits")
async def put_limits(dto: ScoreLimits, lead: Lead, db: Db) -> ScoreLimits:
    return await service.save_limits(db, dto, lead)


@router.post("/rule-sets", status_code=status.HTTP_201_CREATED)
async def post_rule_set(dto: CreateRuleSet, lead: Lead, db: Db) -> RuleSet:
    return await service.create_rule_set(db, dto, lead)


@router.put("/rule-sets/{rule_set_id}")
async def put_rule_set(rule_set_id: UUID, dto: SaveRuleSet, lead: Lead, db: Db) -> RuleSet:
    return await service.save_rule_set(db, rule_set_id, dto, lead)


@router.delete("/rule-sets/{rule_set_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_rule_set(rule_set_id: UUID, lead: Lead, db: Db) -> None:
    await service.delete_rule_set(db, rule_set_id, lead)


@router.put("/projects/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
async def put_project(project_id: UUID, dto: AssignProject, lead: Lead, db: Db) -> None:
    await service.assign_project(db, project_id, dto.rule_set_id, lead)


@router.post("/preview")
async def post_preview(
    dto: PreviewRequest, _lead: Lead, visible: ProjectFilter, db: Db
) -> Preview:
    return await service.preview(db, dto, visible)
