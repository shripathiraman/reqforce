from __future__ import annotations

from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends, Response, status
from pydantic import BaseModel, ConfigDict
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.database import get_db
from src.exceptions import BadRequestError, NotFoundError
from src.identity.security import CurrentUser, get_current_user, require_roles
from src.langfuse_client import get_system_prompt, upsert_langfuse_prompt
from src.workspace.templates.models import ScoringTemplate

router = APIRouter(prefix="/templates", tags=["scoring-templates"])


class GenericPayload(BaseModel):
    model_config = ConfigDict(extra="allow")


def _ser(t: ScoringTemplate) -> dict[str, Any]:
    return {
        "id": str(t.id),
        "name": t.name,
        "description": t.description,
        "isBuiltin": bool(t.is_builtin),
        "rules": t.rules,
        "llmPromptBase": t.llm_prompt_base,
        "llmInstructionTags": t.llm_instruction_tags,
        "createdBy": str(t.created_by),
        "version": t.version,
        "parentTemplateId": str(t.parent_template_id) if t.parent_template_id else None,
        "industry": t.industry,
        "tier": t.tier,
        "tenantId": str(t.tenant_id) if t.tenant_id else None,
        "langfusePromptName": t.langfuse_prompt_name,
        "createdAt": t.created_at.isoformat() if t.created_at else None,
        "updatedAt": t.updated_at.isoformat() if t.updated_at else None,
    }


@router.get("")
async def list_templates(
    _user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    rows = (
        (await db.execute(select(ScoringTemplate).order_by(ScoringTemplate.name.asc())))
        .scalars()
        .all()
    )
    return [_ser(r) for r in rows]


@router.get("/builtin")
async def list_builtin_templates(
    _user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    rows = (
        (
            await db.execute(
                select(ScoringTemplate).where(ScoringTemplate.is_builtin.is_(True))
            )
        )
        .scalars()
        .all()
    )
    return [_ser(r) for r in rows]


@router.get("/premium")
async def list_premium_templates(
    _user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    rows = (
        (
            await db.execute(
                select(ScoringTemplate).where(ScoringTemplate.tier == "premium")
            )
        )
        .scalars()
        .all()
    )
    return [_ser(r) for r in rows]


@router.get("/industry/{industry}")
async def list_by_industry(
    industry: str,
    _user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    rows = (
        (
            await db.execute(
                select(ScoringTemplate).where(ScoringTemplate.industry == industry)
            )
        )
        .scalars()
        .all()
    )
    return [_ser(r) for r in rows]


@router.get("/{template_id}")
async def get_template(
    template_id: UUID,
    _user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    t = await db.get(ScoringTemplate, template_id)
    if t is None:
        raise NotFoundError("Scoring template not found")
    return _ser(t)


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_template(
    dto: GenericPayload,
    user: CurrentUser = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    d = dto.model_dump()
    t = ScoringTemplate(
        name=str(d["name"]),
        description=d.get("description"),
        is_builtin=False,
        rules=d.get("rules", []),
        llm_prompt_base=str(d.get("llmPromptBase", "")),
        llm_instruction_tags=d.get("llmInstructionTags", []),
        created_by=user.user_id,
        version=1,
        parent_template_id=UUID(d["parentTemplateId"]) if d.get("parentTemplateId") else None,
        industry=d.get("industry"),
        tier=str(d.get("tier", "standard")),
        tenant_id=UUID(user.tenant_id),
        langfuse_prompt_name=d.get("langfusePromptName"),
    )
    db.add(t)
    await db.commit()
    await db.refresh(t)
    return _ser(t)


@router.put("/{template_id}")
async def update_template(
    template_id: UUID,
    dto: GenericPayload,
    _user: CurrentUser = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    t = await db.get(ScoringTemplate, template_id)
    if t is None:
        raise NotFoundError("Scoring template not found")
    d = dto.model_dump(exclude_unset=True)
    if "name" in d:
        t.name = d["name"]
    if "description" in d:
        t.description = d["description"]
    if "rules" in d:
        t.rules = d["rules"]
    if "llmPromptBase" in d:
        t.llm_prompt_base = d["llmPromptBase"]
    if "llmInstructionTags" in d:
        t.llm_instruction_tags = d["llmInstructionTags"]
    if "industry" in d:
        t.industry = d["industry"]
    if "tier" in d:
        t.tier = d["tier"]
    if "langfusePromptName" in d:
        t.langfuse_prompt_name = d["langfusePromptName"]
    t.version += 1
    await db.commit()
    await db.refresh(t)
    return _ser(t)


@router.delete("/{template_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_template(
    template_id: UUID,
    _user: CurrentUser = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
) -> Response:
    t = await db.get(ScoringTemplate, template_id)
    if t is None:
        raise NotFoundError("Scoring template not found")
    if t.is_builtin:
        raise BadRequestError("Built-in templates cannot be deleted")
    await db.delete(t)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{template_id}/prompt")
async def get_template_prompt(
    template_id: UUID,
    _user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    t = await db.get(ScoringTemplate, template_id)
    if t is None:
        raise NotFoundError("Scoring template not found")
    if t.langfuse_prompt_name:
        lf = get_system_prompt(t.langfuse_prompt_name)
        if not lf["isFallback"]:
            return {
                "templateId": str(t.id),
                "langfusePromptName": t.langfuse_prompt_name,
                "prompt": lf["prompt"],
                "instructionTags": t.llm_instruction_tags,
                "version": lf["version"],
                "source": "langfuse",
            }
    return {
        "templateId": str(t.id),
        "langfusePromptName": t.langfuse_prompt_name,
        "prompt": t.llm_prompt_base,
        "instructionTags": t.llm_instruction_tags,
        "version": t.version,
        "source": "database",
    }


@router.post("/{template_id}/prompt/sync")
async def sync_template_prompt(
    template_id: UUID,
    _user: CurrentUser = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    t = await db.get(ScoringTemplate, template_id)
    if t is None:
        raise NotFoundError("Scoring template not found")
    prompt_name = t.langfuse_prompt_name or f"template_{str(t.id)[:8]}"
    result = upsert_langfuse_prompt(prompt_name, t.llm_prompt_base)
    if result.get("synced") and not t.langfuse_prompt_name:
        t.langfuse_prompt_name = prompt_name
        await db.commit()
    return {
        **result,
        "templateId": str(t.id),
        "langfusePromptName": prompt_name,
    }
