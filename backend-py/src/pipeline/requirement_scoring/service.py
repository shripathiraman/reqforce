from __future__ import annotations

from collections.abc import Iterable
from datetime import UTC, datetime
from typing import Any
from uuid import UUID

from sqlalchemy import ColumnElement, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.pipeline.jira.models import JiraTicket, requirement_score_label
from src.pipeline.requirement_scoring.rules import evaluate, not_evaluated
from src.pipeline.requirement_scoring.schemas import RequirementEvaluation, ScoreResponse


def _texts(value: Any) -> list[str]:
    """Criteria are a list, or text with one on each line."""
    if isinstance(value, str):
        return value.splitlines()
    return [str(item) for item in value] if isinstance(value, list) else []


def _evaluate(ticket: JiraTicket, description: str | None) -> RequirementEvaluation:
    return evaluate(
        title=ticket.summary,
        business_value=description or "",
        criteria=_texts(ticket.acceptance_criteria),
        constraints=_texts((ticket.parsed_fields or {}).get("constraints")),
    )


def _score(ticket: JiraTicket) -> None:
    evaluation = _evaluate(ticket, ticket.description)
    ticket.requirement_score = evaluation.total_score
    ticket.requirement_score_pct = evaluation.total_pct
    ticket.requirement_evaluation = evaluation.model_dump(by_alias=True, exclude_none=True)
    ticket.requirement_scored_at = datetime.now(UTC)


async def score_ticket(db: AsyncSession, ticket: JiraTicket) -> ScoreResponse:
    _score(ticket)
    await db.commit()
    await db.refresh(ticket)
    return stored_score(ticket)


async def score_batch(
    db: AsyncSession, ticket_ids: Iterable[UUID], visible: ColumnElement[bool]
) -> int:
    tickets = (
        await db.scalars(select(JiraTicket).where(JiraTicket.id.in_(ticket_ids), visible))
    ).all()
    for ticket in tickets:
        _score(ticket)
    await db.commit()
    return len(tickets)


def simulate_score(ticket: JiraTicket, description: str) -> ScoreResponse:
    evaluation = _evaluate(ticket, description)
    return _response(ticket.id, evaluation, datetime.now(UTC))


def stored_score(ticket: JiraTicket) -> ScoreResponse:
    evaluation = ticket.readable_evaluation
    return ScoreResponse(
        ticket_id=ticket.id,
        requirement_score=ticket.requirement_score or 0,
        requirement_score_pct=ticket.requirement_score_pct or 0,
        requirement_score_label=ticket.requirement_score_label,
        requirement_scored_at=ticket.requirement_scored_at,
        requirement_evaluation=(
            RequirementEvaluation.model_validate(evaluation) if evaluation else not_evaluated()
        ),
    )


def _response(
    ticket_id: UUID, evaluation: RequirementEvaluation, scored_at: datetime
) -> ScoreResponse:
    return ScoreResponse(
        ticket_id=ticket_id,
        requirement_score=evaluation.total_score,
        requirement_score_pct=evaluation.total_pct,
        requirement_score_label=requirement_score_label(
            evaluation.total_score, evaluation.total_pct
        ),
        requirement_scored_at=scored_at,
        requirement_evaluation=evaluation,
    )
