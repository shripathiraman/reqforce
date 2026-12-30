"""Which status a ticket may go to. The table is in docs/specs/ticket-processing.md."""

from __future__ import annotations

from collections.abc import Collection
from typing import Any

from sqlalchemy import Null, null

from src.exceptions import BadRequestError
from src.pipeline.jira.models import JiraTicket
from src.pipeline.jira.models import JiraTicketStatus as Status
from src.workspace.hitl.models import HitlReviewDecision as Decision

CANCELLABLE = {
    Status.READY_FOR_PARSING,
    Status.PARSING,
    Status.SCORING,
    Status.REVIEW_REQUIRED,
    Status.GENERATION_QUEUED,
    Status.GENERATING,
}
REPROCESSABLE = {Status.GENERATED, Status.NEEDS_FIX}
# A new score may move these. The others are not parsed yet, or have test cases on the way.
ROUTABLE = {
    Status.SCORING,
    Status.REVIEW_REQUIRED,
    Status.REJECTED,
    Status.NEEDS_FIX,
    Status.GENERATION_QUEUED,
}
# Parsed, and nothing is under way. A ticket in review needs a person first.
GENERATABLE = {
    Status.GENERATION_QUEUED,
    Status.GENERATED,
    Status.NEEDS_FIX,
    Status.CANCELLED,
    Status.READY_FOR_GENERATION,
}
RESULTS = (
    "parsed_fields",
    "requirement_score",
    "requirement_score_pct",
    "requirement_evaluation",
    "last_error",
)


def assign(ticket: JiraTicket, values: dict[str, Any]) -> None:
    for column, value in values.items():
        current = getattr(ticket, column)
        # A `null()` that is not saved yet cannot be compared
        if (None if isinstance(current, Null) else current) != value:
            # On a JSONB column, None would be saved as the JSON value `null`
            setattr(ticket, column, null() if value is None else value)


def restart(ticket: JiraTicket) -> None:
    """Back to the start, without the results so far."""
    found = (ticket.parsed_fields or {}).get("acceptanceCriteria")
    if found and ticket.acceptance_criteria == found:
        # The parser's, and not a person's
        assign(ticket, {"acceptance_criteria": None})
    assign(ticket, dict.fromkeys(RESULTS))
    ticket.hitl_required = None
    ticket.parse_retry_count = 0
    ticket.score_retry_count = 0
    ticket.status = Status.READY_FOR_PARSING


def _require(ticket: JiraTicket, action: str, allowed: Collection[Status]) -> None:
    if ticket.status not in allowed:
        raise BadRequestError(f"You cannot {action} a ticket with the status '{ticket.status}'")


def review(ticket: JiraTicket, decision: Decision) -> None:
    _require(ticket, "review", {Status.REVIEW_REQUIRED})
    if decision == Decision.REQUESTED_CHANGES:
        return  # It waits until its text changes in Jira, or a person decides again
    ticket.status = (
        Status.GENERATION_QUEUED if decision == Decision.APPROVED else Status.REJECTED
    )
    ticket.last_error = None


def cancel(ticket: JiraTicket) -> None:
    _require(ticket, "cancel", CANCELLABLE)
    ticket.status = Status.CANCELLED


def reprocess(ticket: JiraTicket) -> None:
    _require(ticket, "reprocess", REPROCESSABLE)
    restart(ticket)


def requeue(ticket: JiraTicket) -> None:
    _require(ticket, "requeue", {Status.NEEDS_FIX})
    if not ticket.parsed_fields:
        raise BadRequestError("This ticket was never parsed. Reprocess it instead.")
    ticket.status = Status.GENERATION_QUEUED
    ticket.last_error = None


def queue_generation(ticket: JiraTicket) -> None:
    if ticket.status not in GENERATABLE:
        raise BadRequestError(
            f"{ticket.jira_key} has the status '{ticket.status.value}', so no test cases can be"
            " generated now."
        )
    if not ticket.parsed_fields:
        raise BadRequestError(f"{ticket.jira_key} was never parsed. Process it first.")
    ticket.status = Status.GENERATION_QUEUED
    ticket.last_error = None
