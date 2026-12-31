"""What a rule set adds to the AI prompt for scoring, edited under LLM Orchestration.

People change the checks under /quality-rules.
"""

from __future__ import annotations

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends
from pydantic import Field
from starlette.concurrency import run_in_threadpool

from src.dependencies import Admin, Db
from src.exceptions import NotFoundError
from src.langfuse_client import get_system_prompt, upsert_langfuse_prompt
from src.schemas import CamelModel
from src.workspace.templates.models import ScoringTemplate

router = APIRouter(prefix="/templates", tags=["scoring-templates"])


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
