from __future__ import annotations

from decimal import Decimal
from typing import Any
from uuid import UUID

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from src.audit.models import AuditActionType
from src.audit.tracking import name_action
from src.exceptions import ConflictError, NotFoundError
from src.identity.security import CurrentUser
from src.platform.project_config.models import ProjectScoringConfig, ScoringConfigVersion
from src.platform.project_config.schemas import (
    ConfigVersionResponse,
    ProjectConfigResponse,
    UpsertProjectConfigRequest,
)
from src.workspace.templates.models import ScoringTemplate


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


def _to_version(v: ScoringConfigVersion, number: int) -> ConfigVersionResponse:
    return ConfigVersionResponse(
        id=v.id,
        configId=v.config_id,
        versionNumber=number,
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


async def _add_version(
    db: AsyncSession, cfg: ProjectScoringConfig, user_id: UUID, summary: str
) -> None:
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
            change_summary=summary[:500],
            is_current=True,
            can_rollback=True,
        )
    )


async def follow_template(
    db: AsyncSession, project_id: UUID, template: ScoringTemplate, user: CurrentUser
) -> None:
    """The project gives up its own rules. Its limits and AI settings stay. The caller commits."""
    cfg = await _get_active_entity(db, project_id)
    if cfg is None:
        if template.is_standard:
            return  # It follows the standard already
        cfg = ProjectScoringConfig(
            project_id=project_id, created_by=user.user_id, tenant_id=UUID(user.tenant_id)
        )
        db.add(cfg)
    cfg.template_id = template.id
    cfg.rule_overrides = None
    cfg.is_active = True
    await db.flush()
    # For the values that the database fills in
    await db.refresh(cfg)
    name = "company standard" if template.is_standard else f"rule set {template.name}"
    await _add_version(db, cfg, user.user_id, f"Follows the {name}")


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

    await _add_version(db, cfg, user_id, dto.changeSummary or "Updated scoring configuration")
    await db.commit()
    await db.refresh(cfg)
    return _to_response(cfg)


async def _versions(
    db: AsyncSession, project_id: UUID
) -> tuple[ProjectScoringConfig, list[ConfigVersionResponse]]:
    """The config of the project and its versions, newest first."""
    cfg = await _get_active_entity(db, project_id)
    if cfg is None:
        raise NotFoundError("No scoring config found for this project")
    rows = await db.scalars(
        select(ScoringConfigVersion)
        .where(ScoringConfigVersion.config_id == cfg.id)
        .order_by(ScoringConfigVersion.created_at)
    )
    return cfg, [_to_version(row, number) for number, row in enumerate(rows, 1)][::-1]


async def get_config_history(db: AsyncSession, project_id: UUID) -> list[ConfigVersionResponse]:
    return (await _versions(db, project_id))[1]


async def _version(
    db: AsyncSession, project_id: UUID, version_id: UUID
) -> tuple[ProjectScoringConfig, ConfigVersionResponse]:
    cfg, versions = await _versions(db, project_id)
    for version in versions:
        if version.id == version_id:
            return cfg, version
    raise NotFoundError("Config version not found")


async def get_config_version(
    db: AsyncSession, project_id: UUID, version_id: UUID
) -> ConfigVersionResponse:
    return (await _version(db, project_id, version_id))[1]


async def rollback_project_config(
    db: AsyncSession, project_id: UUID, version_id: UUID, user_id: UUID
) -> ProjectConfigResponse:
    cfg, target = await _version(db, project_id, version_id)
    name_action(db, AuditActionType.SCORING_CONFIG_ROLLBACK)
    snap = target.configSnapshot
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

    await _add_version(db, cfg, user_id, f"Rollback to version {target.versionNumber}")
    await db.commit()
    await db.refresh(cfg)
    return _to_response(cfg)
