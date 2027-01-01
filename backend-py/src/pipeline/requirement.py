"""The requirement of a ticket, as it is scored, reviewed and tested.

Title, description and acceptance criteria are the ticket's own, which people can edit. The parser
keeps a copy of them in `parsed_fields` that an edit does not change, so do not read that copy.
Only constraints and preconditions come from it, because the ticket has no field for them.
"""

from __future__ import annotations

from typing import Any

from src.pipeline.jira.models import JiraTicket


def requirement_lists(ticket: JiraTicket) -> tuple[list[str], list[str]]:
    """Acceptance criteria and constraints."""
    constraints = (ticket.parsed_fields or {}).get("constraints")
    return _texts(ticket.acceptance_criteria), _texts(constraints)


def _texts(value: Any) -> list[str]:
    """Criteria are a list, or text with one on each line."""
    items = value.splitlines() if isinstance(value, str) else value
    if not isinstance(items, list):
        return []
    return [str(item) for item in items if str(item).strip()]
