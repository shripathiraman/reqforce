from __future__ import annotations

from decimal import Decimal
from typing import Any
from uuid import UUID

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from src.exceptions import ConflictError, NotFoundError
from src.pipeline.jira.models import JiraTicket
from src.platform.project_config.models import ProjectScoringConfig, ScoringConfigVersion
from src.platform.project_config.schemas import (
    ConfigVersionResponse,
    ProjectConfigResponse,
    UpsertProjectConfigRequest,
)


def _to_response(c: ProjectScoringConfig) -> ProjectConfigResponse:
    return ProjectConfigResponse(
        id=c.id,
        projectId=c.project_id,
        templateId=c.template_id,
        ruleOverrides=c.rule_overrides,
        promptOverrideTags=c.prompt_override_tags,
        customPrompt=c.custom_prompt,
        thresholdBlocker=c.threshold_blocker,
        thresholdRefinement=c.threshold_refinement,
        ruleEngineWeight=float(c.rule_engine_weight),
        llmAdjustmentWeight=float(c.llm_adjustment_weight),
        strategyMapping=c.strategy_mapping or {},
        llmModel=c.llm_model,
        llmMaxTokens=c.llm_max_tokens,
        llmConfidenceThreshold=c.llm_confidence_threshold,
        isActive=bool(c.is_active),
        createdBy=c.created_by,
        createdAt=c.created_at,
        updatedAt=c.updated_at,
    )


def _to_version(v: ScoringConfigVersion) -> ConfigVersionResponse:
    return ConfigVersionResponse(
        id=v.id,
        configId=v.config_id,
        configSnapshot=v.config_snapshot or {},
        changedBy=v.changed_by,
        changeSummary=v.change_summary,
        isCurrent=bool(v.is_current),
        canRollback=bool(v.can_rollback),
        createdAt=v.created_at,
    )


def _snapshot(c: ProjectScoringConfig) -> dict[str, Any]:
    return {
        "templateId": str(c.template_id),
        "ruleOverrides": c.rule_overrides,
        "promptOverrideTags": c.prompt_override_tags,
        "customPrompt": c.custom_prompt,
        "thresholdBlocker": c.threshold_blocker,
        "thresholdRefinement": c.threshold_refinement,
        "ruleEngineWeight": float(c.rule_engine_weight),
        "llmAdjustmentWeight": float(c.llm_adjustment_weight),
        "strategyMapping": c.strategy_mapping,
        "llmModel": c.llm_model,
        "llmMaxTokens": c.llm_max_tokens,
        "llmConfidenceThreshold": c.llm_confidence_threshold,
        "isActive": bool(c.is_active),
    }


async def _get_active_entity(db: AsyncSession, project_id: UUID) -> ProjectScoringConfig | None:
    return (
        await db.execute(
            select(ProjectScoringConfig)
            .where(ProjectScoringConfig.project_id == project_id)
            .order_by(ProjectScoringConfig.updated_at.desc())
            .limit(1)
        )
    ).scalar_one_or_none()


async def get_project_config(db: AsyncSession, project_id: UUID) -> ProjectConfigResponse:
    cfg = await _get_active_entity(db, project_id)
    if cfg is None:
        raise NotFoundError("No scoring config found for this project")
    return _to_response(cfg)


async def create_project_config(
    db: AsyncSession,
    project_id: UUID,
    dto: UpsertProjectConfigRequest,
    user_id: UUID,
    tenant_id: str | None = None,
) -> ProjectConfigResponse:
    existing = await _get_active_entity(db, project_id)
    if existing is not None:
        raise ConflictError("Config already exists for this project — use PUT to update")

    cfg = ProjectScoringConfig(
        project_id=project_id,
        template_id=dto.templateId,
        rule_overrides=dto.ruleOverrides,
        prompt_override_tags=dto.promptOverrideTags,
        custom_prompt=dto.customPrompt,
        threshold_blocker=dto.thresholdBlocker,
        threshold_refinement=dto.thresholdRefinement,
        rule_engine_weight=Decimal(str(dto.ruleEngineWeight)),
        llm_adjustment_weight=Decimal(str(dto.llmAdjustmentWeight)),
        strategy_mapping=dto.strategyMapping
        or {"0-3": "MAJOR_REVISION", "4-6": "QUICK_FIX", "7-9": "READY"},
        llm_model=dto.llmModel,
        llm_max_tokens=dto.llmMaxTokens,
        llm_confidence_threshold=dto.llmConfidenceThreshold,
        is_active=dto.isActive,
        created_by=user_id,
        tenant_id=UUID(tenant_id) if tenant_id else None,
    )
    db.add(cfg)
    await db.flush()

    db.add(
        ScoringConfigVersion(
            config_id=cfg.id,
            config_snapshot=_snapshot(cfg),
            changed_by=user_id,
            change_summary=dto.changeSummary or "Initial configuration",
            is_current=True,
            can_rollback=True,
        )
    )
    await db.commit()
    await db.refresh(cfg)
    return _to_response(cfg)


async def update_project_config(
    db: AsyncSession, project_id: UUID, dto: UpsertProjectConfigRequest, user_id: UUID
) -> ProjectConfigResponse:
    cfg = await _get_active_entity(db, project_id)
    if cfg is None:
        raise NotFoundError("No scoring config found for this project")

    cfg.template_id = dto.templateId
    cfg.rule_overrides = dto.ruleOverrides
    cfg.prompt_override_tags = dto.promptOverrideTags
    cfg.custom_prompt = dto.customPrompt
    cfg.threshold_blocker = dto.thresholdBlocker
    cfg.threshold_refinement = dto.thresholdRefinement
    cfg.rule_engine_weight = Decimal(str(dto.ruleEngineWeight))
    cfg.llm_adjustment_weight = Decimal(str(dto.llmAdjustmentWeight))
    if dto.strategyMapping is not None:
        cfg.strategy_mapping = dto.strategyMapping
    cfg.llm_model = dto.llmModel
    cfg.llm_max_tokens = dto.llmMaxTokens
    cfg.llm_confidence_threshold = dto.llmConfidenceThreshold
    cfg.is_active = dto.isActive

    await db.execute(
        update(ScoringConfigVersion)
        .where(ScoringConfigVersion.config_id == cfg.id, ScoringConfigVersion.is_current.is_(True))
        .values(is_current=False)
    )
    db.add(
        ScoringConfigVersion(
            config_id=cfg.id,
            config_snapshot=_snapshot(cfg),
            changed_by=user_id,
            change_summary=dto.changeSummary or "Updated scoring configuration",
            is_current=True,
            can_rollback=True,
        )
    )
    await db.commit()
    await db.refresh(cfg)
    return _to_response(cfg)


async def get_config_history(db: AsyncSession, project_id: UUID) -> list[ConfigVersionResponse]:
    cfg = await _get_active_entity(db, project_id)
    if cfg is None:
        raise NotFoundError("No scoring config found for this project")
    rows = (
        (
            await db.execute(
                select(ScoringConfigVersion)
                .where(ScoringConfigVersion.config_id == cfg.id)
                .order_by(ScoringConfigVersion.created_at.desc())
            )
        )
        .scalars()
        .all()
    )
    return [_to_version(r) for r in rows]


async def get_config_version(
    db: AsyncSession, project_id: UUID, version_id: UUID
) -> ConfigVersionResponse:
    cfg = await _get_active_entity(db, project_id)
    if cfg is None:
        raise NotFoundError("No scoring config found for this project")
    row = (
        await db.execute(
            select(ScoringConfigVersion).where(
                ScoringConfigVersion.id == version_id,
                ScoringConfigVersion.config_id == cfg.id,
            )
        )
    ).scalar_one_or_none()
    if row is None:
        raise NotFoundError("Config version not found")
    return _to_version(row)


async def rollback_project_config(
    db: AsyncSession, project_id: UUID, version_id: UUID, user_id: UUID
) -> ProjectConfigResponse:
    cfg = await _get_active_entity(db, project_id)
    if cfg is None:
        raise NotFoundError("No scoring config found for this project")
    target = (
        await db.execute(
            select(ScoringConfigVersion).where(
                ScoringConfigVersion.id == version_id,
                ScoringConfigVersion.config_id == cfg.id,
            )
        )
    ).scalar_one_or_none()
    if target is None:
        raise NotFoundError("Config version not found")

    snap = target.config_snapshot or {}
    if snap.get("templateId"):
        cfg.template_id = UUID(str(snap["templateId"]))
    cfg.rule_overrides = snap.get("ruleOverrides")
    cfg.prompt_override_tags = snap.get("promptOverrideTags")
    cfg.custom_prompt = snap.get("customPrompt")
    cfg.threshold_blocker = int(snap.get("thresholdBlocker", cfg.threshold_blocker))
    cfg.threshold_refinement = int(snap.get("thresholdRefinement", cfg.threshold_refinement))
    cfg.rule_engine_weight = Decimal(str(snap.get("ruleEngineWeight", cfg.rule_engine_weight)))
    cfg.llm_adjustment_weight = Decimal(
        str(snap.get("llmAdjustmentWeight", cfg.llm_adjustment_weight))
    )
    if snap.get("strategyMapping"):
        cfg.strategy_mapping = snap["strategyMapping"]
    cfg.llm_model = snap.get("llmModel")
    cfg.llm_max_tokens = int(snap.get("llmMaxTokens", cfg.llm_max_tokens))
    cfg.llm_confidence_threshold = int(
        snap.get("llmConfidenceThreshold", cfg.llm_confidence_threshold)
    )
    cfg.is_active = bool(snap.get("isActive", True))

    await db.execute(
        update(ScoringConfigVersion)
        .where(ScoringConfigVersion.config_id == cfg.id, ScoringConfigVersion.is_current.is_(True))
        .values(is_current=False)
    )
    db.add(
        ScoringConfigVersion(
            config_id=cfg.id,
            config_snapshot=_snapshot(cfg),
            changed_by=user_id,
            change_summary=f"Rollback to version {version_id}",
            is_current=True,
            can_rollback=True,
        )
    )
    await db.commit()
    await db.refresh(cfg)
    return _to_response(cfg)


async def dry_run_rules(
    db: AsyncSession, project_id: UUID, rules: list[dict[str, Any]], limit: int = 10
) -> list[dict[str, Any]]:
    tickets = (
        (
            await db.execute(
                select(JiraTicket)
                .where(JiraTicket.project_id == project_id)
                .order_by(JiraTicket.updated_at.desc())
                .limit(min(max(limit, 1), 20))
            )
        )
        .scalars()
        .all()
    )
    results = []
    for ticket in tickets:
        score = 0
        max_score = 0
        rule_results = []
        for rule in rules:
            if not rule.get("enabled", True):
                continue
            pts = int(rule.get("points", 1))
            max_score += pts
            has_content = bool(ticket.description or ticket.acceptance_criteria)
            passed = has_content
            if passed:
                score += pts
            rule_results.append(
                {
                    "ruleId": rule.get("id"),
                    "name": rule.get("name"),
                    "passed": passed,
                    "points": pts if passed else 0,
                }
            )
        pct = round((score / max_score) * 100) if max_score > 0 else 0
        results.append(
            {
                "ticketId": str(ticket.id),
                "jiraKey": ticket.jira_key,
                "summary": ticket.summary,
                "previousScore": ticket.requirement_score,
                "simulatedScore": score,
                "maxScore": max_score,
                "simulatedScorePct": pct,
                "ruleResults": rule_results,
            }
        )
    return results
