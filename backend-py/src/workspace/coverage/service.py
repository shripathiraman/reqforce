"""Requirement coverage, counted from the stored tickets and test cases.

A ticket needs one test case for each acceptance criterion, or five when it has no list of
criteria. At 80% of that it is covered.
"""

from __future__ import annotations

from sqlalchemy import Subquery, case, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.pipeline.jira.models import JiraTicket
from src.workspace.coverage.models import TicketCoverage
from src.workspace.coverage.schemas import (
    CoverageSummaryResponse,
    ModuleCoverageItem,
    TicketCoverageItem,
)
from src.workspace.test_cases.models import TestCase, TestCaseStatus

DEFAULT_EXPECTED_TESTS = 5
COVERED_FROM = 80


def _scored_tickets() -> Subquery:
    """One row per ticket, with its test count, expected count and score from 0 to 100."""
    test_counts = (
        select(TestCase.ticket_id, func.count().label("test_count"))
        .where(TestCase.status != TestCaseStatus.ARCHIVED)
        .group_by(TestCase.ticket_id)
        .subquery()
    )
    criteria = JiraTicket.acceptance_criteria
    criteria_count = case(
        (func.jsonb_typeof(criteria) == "array", func.jsonb_array_length(criteria)), else_=0
    )
    counted = (
        select(
            JiraTicket.jira_key,
            JiraTicket.summary,
            JiraTicket.module,
            JiraTicket.priority,
            func.coalesce(test_counts.c.test_count, 0).label("test_count"),
            func.coalesce(func.nullif(criteria_count, 0), DEFAULT_EXPECTED_TESTS).label(
                "expected_count"
            ),
        )
        .outerjoin(test_counts, test_counts.c.ticket_id == JiraTicket.id)
        .subquery()
    )
    score = func.least(counted.c.test_count * 100.0 / counted.c.expected_count, 100)
    scored = select(counted, score.label("score")).subquery()
    status = case(
        (scored.c.score >= COVERED_FROM, "covered"),
        (scored.c.score > 0, "partial"),
        else_="missing",
    )
    return select(scored, status.label("status")).subquery()


async def list_ticket_coverage(db: AsyncSession) -> list[TicketCoverageItem]:
    ticket = _scored_tickets()
    latest_gaps = (
        select(TicketCoverage.gap_analysis)
        .where(TicketCoverage.ticket_id == ticket.c.jira_key)
        .order_by(TicketCoverage.updated_at.desc())
        .limit(1)
        .scalar_subquery()
    )
    rows = await db.execute(select(ticket, latest_gaps.label("gaps")).order_by(ticket.c.jira_key))
    return [
        TicketCoverageItem(
            ticketId=row.jira_key,
            title=row.summary,
            module=row.module,
            priority=row.priority,
            testCount=row.test_count,
            expectedCount=row.expected_count,
            score=row.score,
            status=row.status,
            gaps=row.gaps,
        )
        for row in rows
    ]


async def summarise_modules(db: AsyncSession) -> CoverageSummaryResponse:
    ticket = _scored_tickets()
    # A module saved as an empty string counts as no module, as in the legacy backend
    name = func.coalesce(func.nullif(ticket.c.module, ""), "Unassigned")
    rows = await db.execute(
        select(
            name.label("name"),
            func.count().label("total"),
            func.count().filter(ticket.c.status == "covered").label("covered"),
            func.count().filter(ticket.c.status == "partial").label("partial"),
            func.count().filter(ticket.c.status == "missing").label("missing"),
            func.round(func.avg(ticket.c.score)).label("score"),
        )
        .group_by(name)
        .order_by(name)
    )
    return CoverageSummaryResponse(
        modules=[
            ModuleCoverageItem(
                name=row.name,
                totalTickets=row.total,
                coveredCount=row.covered,
                partialCount=row.partial,
                missingCount=row.missing,
                score=row.score,
            )
            for row in rows
        ]
    )
