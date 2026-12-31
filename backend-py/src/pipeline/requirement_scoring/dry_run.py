"""Try out scoring rules on tickets that already have a score. Saves nothing."""

from __future__ import annotations

from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.pipeline.jira.client import description_text
from src.pipeline.jira.models import JiraTicket
from src.pipeline.requirement_scoring.configurable import (
    ScoringRule,
    active_rules,
    met_rules,
    rules_score,
)
from src.pipeline.requirement_scoring.schemas import DryRunResult
from src.pipeline.requirement_scoring.service import requirement_lists


def _test(ticket: JiraTicket, rules: list[ScoringRule]) -> DryRunResult:
    description = description_text(ticket.description)
    met = met_rules(rules, ticket.summary, description, *requirement_lists(ticket))
    # The AI is not asked, so its adjustment stays out of the current score too
    evaluation = ticket.requirement_evaluation or {}
    current: int = evaluation.get("rulesScore", ticket.requirement_score or 0)
    proposed = rules_score(len(met), len(active_rules(rules)))
    return DryRunResult(
        ticket_key=ticket.jira_key,
        summary=ticket.summary,
        current_score=current,
        proposed_score=proposed,
        delta=proposed - current,
        fired_rules=[rule.name for rule in met],
    )


async def dry_run(
    db: AsyncSession, project_id: UUID, rules: list[ScoringRule], limit: int
) -> list[DryRunResult]:
    """The tickets of the project that were scored last, newest first."""
    tickets = await db.scalars(
        select(JiraTicket)
        .where(JiraTicket.project_id == project_id, JiraTicket.requirement_score.is_not(None))
        .order_by(JiraTicket.requirement_scored_at.desc().nulls_last(), JiraTicket.jira_key)
        .limit(limit)
    )
    return [_test(ticket, rules) for ticket in tickets]
