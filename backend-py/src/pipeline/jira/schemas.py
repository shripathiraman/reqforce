from __future__ import annotations

from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, Field

FieldRole = Literal["primary", "context", "excluded"]
SystemColumn = Literal[
    "acceptanceCriteria", "module", "storyPoints", "sprint", "description", "summary"
]


class AddProjectMemberRequest(BaseModel):
    userId: UUID


class FieldAssignment(BaseModel):
    # The ID becomes an XML tag in the prompt, so only the characters Jira uses are allowed.
    id: Annotated[str, Field(pattern=r"^[A-Za-z][A-Za-z0-9_.\-]*$", max_length=100)]
    role: FieldRole
    mapTo: SystemColumn | None = None


class PromptPreviewRequest(BaseModel):
    """Unsaved assignments from the form. Leave out to preview the saved ones."""

    fieldsToExtract: list[FieldAssignment] | None = None


class FieldBreakdown(BaseModel):
    primary: list[str]
    context: list[str]
    excluded: list[str]


class PromptPreviewResponse(BaseModel):
    xml: str
    systemPrompt: str
    sampleTicketKey: str | None
    fieldBreakdown: FieldBreakdown
    emptyFields: list[str]


class SyncError(BaseModel):
    projectKey: str
    error: str


class SyncResult(BaseModel):
    # Tickets that were added or changed
    synced: int
    projects: list[str]
    errors: list[SyncError]


# 0 is off
PollingInterval = Literal[0, 5, 15, 30, 60]


class UpdatePollingRequest(BaseModel):
    intervalMinutes: PollingInterval


class PollingResponse(BaseModel):
    intervalMinutes: PollingInterval
    lastRunAt: datetime | None
    # What failed in the last run
    errors: list[SyncError]
