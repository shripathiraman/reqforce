from __future__ import annotations

from typing import Annotated
from uuid import UUID

from pydantic import Field, StringConstraints

from src.platform.llm.agent import Provenance
from src.schemas import CamelModel

Criterion = Annotated[str, StringConstraints(strip_whitespace=True, min_length=5)]


class ParsedRequirement(CamelModel):
    """What the model must return."""

    title: str = Field(min_length=5, description="A clear, concise title")
    module: str = Field(
        min_length=1,
        max_length=255,
        description="The feature area, for example Authentication or Payments",
    )
    description: str = Field(min_length=10, description="A clean, well-structured description")
    acceptance_criteria: list[Criterion] = Field(
        description="Those that the ticket states, one item each. Empty if it states none"
    )
    preconditions: list[str] = Field(
        description="What the ticket says must be true before a test starts. Empty if nothing"
    )
    constraints: list[str] = Field(
        description="Technical or business limits that the ticket states. Empty if none"
    )
    priority: str = Field(description="For example High, Medium or Low")


class StoredRequirement(ParsedRequirement):
    story_id: str
    provenance: Provenance


class ParseTicketsRequest(CamelModel):
    ticket_ids: list[UUID] = Field(max_length=100)


class TicketError(CamelModel):
    ticket_id: UUID
    error: str


class ProcessTicketsResponse(CamelModel):
    # Tickets for which a job was sent
    processed: int
    errors: list[TicketError]
