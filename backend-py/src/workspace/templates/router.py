"""Scoring templates as Connector Settings and LLM Orchestration see them.

People change the checks under /quality-rules.
"""

from __future__ import annotations

from typing import Annotated, Any
from uuid import UUID

from fastapi import APIRouter, Depends
from pydantic import Field
from sqlalchemy import select
from starlette.concurrency import run_in_threadpool

from src.dependencies import Admin, Db, User
from src.exceptions import NotFoundError
from src.langfuse_client import get_system_prompt, upsert_langfuse_prompt
from src.pipeline.requirement_scoring.config import (
    company_standard,
    merged_rules,
    template_chain,
)
from src.schemas import CamelModel, UtcDatetime
from src.workspace.templates.models import ScoringTemplate

router = APIRouter(prefix="/templates", tags=["scoring-templates"])


class TemplateResponse(CamelModel):
    id: UUID
    name: str
    description: str | None
    is_builtin: bool
    is_standard: bool
    # With those of the company standard
    rules: list[dict[str, Any]]
    industry: str | None
    tier: str
    version: int
    created_at: UtcDatetime
    updated_at: UtcDatetime


class PromptResponse(CamelModel):
    template_id: UUID
    prompt: str
    # False if Langfuse has an older text, because it could not be reached
    synced: bool = True


class SavePrompt(CamelModel):
    prompt: str = Field(max_length=20_000)


async def _find(template_id: UUID, db: Db) -> ScoringTemplate:
    template = await db.get(ScoringTemplate, template_id)
    if template is None:
        raise NotFoundError("Scoring template not found")
    return template


@router.get("")
async def list_templates(_user: User, db: Db) -> list[TemplateResponse]:
    standard = await company_standard(db)
    templates = await db.scalars(
        select(ScoringTemplate).order_by(ScoringTemplate.is_standard.desc(), ScoringTemplate.name)
    )
    return [
        TemplateResponse(
            id=template.id,
            name=template.name,
            description=template.description,
            is_builtin=template.is_builtin,
            is_standard=template.is_standard,
            rules=merged_rules(await template_chain(db, standard, template.id)),
            industry=template.industry,
            tier=template.tier,
            version=template.version,
            created_at=template.created_at,
            updated_at=template.updated_at,
        )
        for template in templates.all()
    ]


@router.get("/{template_id}/prompt")
async def read_prompt(template: Annotated[ScoringTemplate, Depends(_find)], _admin: Admin) -> PromptResponse:
    text = template.llm_prompt_base
    if template.langfuse_prompt_name:
        found = await run_in_threadpool(get_system_prompt, template.langfuse_prompt_name)
        if not found["isFallback"]:
            text = found["prompt"]
    return PromptResponse(template_id=template.id, prompt=text)


@router.put("/{template_id}/prompt")
async def put_prompt(
    template: Annotated[ScoringTemplate, Depends(_find)], dto: SavePrompt, _admin: Admin, db: Db
) -> PromptResponse:
    synced = True
    if template.langfuse_prompt_name:
        # Scoring reads the text in Langfuse first
        result = await run_in_threadpool(
            upsert_langfuse_prompt, template.langfuse_prompt_name, dto.prompt
        )
        synced = bool(result.get("synced"))
    template.llm_prompt_base = dto.prompt
    template.version += 1
    await db.commit()
    return PromptResponse(template_id=template.id, prompt=dto.prompt, synced=synced)
