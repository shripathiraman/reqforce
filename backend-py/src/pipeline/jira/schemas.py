from __future__ import annotations

from datetime import datetime
from typing import Annotated, Any, Literal
from uuid import UUID

from pydantic import AfterValidator, BaseModel, BeforeValidator, Field, StringConstraints

from src.pipeline.jira.models import JiraTicketStatus
from src.schemas import CamelModel, Pagination, UtcDatetime

FieldRole = Literal["primary", "context", "excluded"]
SystemColumn = Literal[
    "acceptanceCriteria", "module", "storyPoints", "sprint", "description", "summary"
]


class FieldAssignment(BaseModel):
    # The ID becomes an XML tag in the prompt, so only the characters Jira uses are allowed.
    id: Annotated[str, Field(pattern=r"^[A-Za-z][A-Za-z0-9_.\-]*$", max_length=100)]
    role: FieldRole
    mapTo: SystemColumn | None = None


ConditionField = Literal[
    "summary", "description", "acceptanceCriteria", "priority", "labels", "storyPoints"
]


class PresenceCondition(BaseModel):
    field: ConditionField
    operator: Literal["isEmpty", "isNotEmpty"]


class ValueCondition(BaseModel):
    field: ConditionField
    operator: Literal["equals", "notEquals", "contains", "hasLabel"]
    value: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=255)]


SkipCondition = Annotated[PresenceCondition | ValueCondition, Field(discriminator="operator")]
JiraNames = Annotated[
    list[Annotated[str, Field(min_length=1, max_length=255)]], Field(max_length=200)
]
# It becomes a part of a Jira address
JiraProjectKey = Annotated[
    str,
    StringConstraints(strip_whitespace=True, pattern=r"^[A-Za-z][A-Za-z0-9_]*$", max_length=50),
    AfterValidator(str.upper),
]
ProjectName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=255)]


class ProjectSettings(CamelModel):
    project_name: ProjectName = ""
    polling_enabled: bool = True
    # An empty list lets every ticket type or status through
    allowed_issue_types: JiraNames = []
    trigger_statuses: JiraNames = []
    sync_mode: Literal["auto", "manual"] = "manual"
    fields_to_extract: Annotated[list[FieldAssignment], Field(max_length=200)] = []
    conditions: Annotated[list[SkipCondition], Field(max_length=50)] = []


class UpdateProjectRequest(ProjectSettings):
    """What is left out stays as it is."""

    # The testers and viewers who may see the project
    member_ids: Annotated[list[UUID], Field(max_length=1000)] = []


class CreateProjectRequest(UpdateProjectRequest):
    project_key: JiraProjectKey


class ProjectResponse(CamelModel):
    id: UUID
    project_key: str
    project_name: str
    polling_enabled: bool
    allowed_issue_types: list[str]
    trigger_statuses: list[str]
    sync_mode: str
    # Loose, so that a rule that an older version saved does not hide the project
    fields_to_extract: list[dict[str, Any]]
    conditions: list[dict[str, Any]]
    ticket_count: int = 0
    last_synced_at: UtcDatetime | None
    created_at: UtcDatetime


class AvailableProject(BaseModel):
    key: str
    name: str


class JiraField(BaseModel):
    id: str
    name: str
    custom: bool


class ProjectChoices(CamelModel):
    issue_types: list[str]
    statuses: list[str]
    fields: list[JiraField]


class PersonResponse(CamelModel):
    """A tester or viewer. Admins and lead BAs see every project."""

    id: UUID
    name: str
    email: str
    role: str
    # The keys of the projects that they may see
    projects: list[str]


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


class ResyncRequest(CamelModel):
    ticket_ids: list[UUID] = Field(min_length=1, max_length=100)


WebhookEvent = Literal["jira:issue_created", "jira:issue_updated"]
WebhookEvents = Annotated[list[WebhookEvent], Field(min_length=1)]
WebhookName = Annotated[str, Field(min_length=1, max_length=255)]
ProjectKey = Annotated[str, Field(max_length=50), AfterValidator(str.upper)]


class CreateWebhookRequest(CamelModel):
    name: WebhookName
    events: WebhookEvents = ["jira:issue_created", "jira:issue_updated"]
    # None listens to every monitored project
    project_key: ProjectKey | None = None


class UpdateWebhookRequest(CamelModel):
    name: WebhookName | None = None
    events: WebhookEvents | None = None
    active: bool | None = None
    project_key: ProjectKey | None = None


class WebhookResponse(CamelModel):
    id: UUID
    name: str
    callback_url: str
    # The table holds text with commas
    events: Annotated[list[str], BeforeValidator(lambda v: v.split(",") if isinstance(v, str) else v)]
    project_key: str | None
    active: bool
    trigger_count: int
    last_triggered_at: UtcDatetime | None
    created_by: UUID
    created_at: UtcDatetime
    updated_at: UtcDatetime


class NewWebhookResponse(WebhookResponse):
    secret: str


class DeliveredIssue(BaseModel):
    key: str = Field(pattern=r"^[A-Z][A-Z0-9_]*-[0-9]+$", max_length=50)


class Delivery(CamelModel):
    """The two parts of Jira's request that ReqForce reads."""

    webhook_event: str
    issue: DeliveredIssue


class DeliveryResponse(CamelModel):
    accepted: bool
    message: str


# 0 is off
PollingInterval = Literal[0, 5, 15, 30, 60]


class UpdatePollingRequest(BaseModel):
    intervalMinutes: PollingInterval


class PollingResponse(BaseModel):
    intervalMinutes: PollingInterval
    lastRunAt: datetime | None
    # What failed in the last run
    errors: list[SyncError]


class ConnectionResponse(PollingResponse):
    """What a lead BA may know about the connection. The account is for admins only."""

    address: str
    isConfigured: bool


ScoreLabel = Literal["Good", "Needs Improvement", "Poor", "Unscored"]


class TicketFilters(CamelModel):
    page: int = Field(default=1, ge=1)
    page_size: int = Field(default=20, ge=1, le=100)
    status: JiraTicketStatus | None = None
    project_id: UUID | None = None
    project_key: str | None = None
    issue_type: str | None = None
    priority: str | None = None
    module: str | None = None
    req_score_label: ScoreLabel | None = None
    search: str | None = None


class TicketResponse(CamelModel):
    id: UUID
    jira_key: str
    jira_id: str
    project_id: UUID
    project_key: str | None
    external_url: str | None
    summary: str
    description: str | None
    jira_status: str | None
    priority: str | None
    issue_type: str | None
    assignee: str | None
    reporter: str | None
    story_points: float | None
    labels: list[Any] | None
    custom_fields: dict[str, Any] | None
    parsed_fields: dict[str, Any] | None
    module: str | None
    sprint_id: str | None
    acceptance_criteria: Any
    status: JiraTicketStatus
    requirement_score: int | None
    requirement_score_pct: int | None
    requirement_score_label: ScoreLabel
    requirement_scored_at: UtcDatetime | None
    requirement_evaluation: dict[str, Any] | None
    hitl_required: bool | None
    parse_retry_count: int
    score_retry_count: int
    last_error: str | None
    content_changed_at: UtcDatetime | None
    fetched_at: UtcDatetime | None
    parsed_at: UtcDatetime | None
    created_at: UtcDatetime
    updated_at: UtcDatetime


class TicketDetailResponse(TicketResponse):
    """With the issue as Jira sent it, which holds the comments and attachments."""

    raw_content: dict[str, Any] | None


class TicketListResponse(CamelModel):
    data: list[TicketResponse]
    pagination: Pagination


class TicketStatsResponse(CamelModel):
    total: int
    ready: int
    new: int
    # Tickets by the state of their generation jobs
    generated: int
    in_progress: int
    failed: int
    last_synced_at: UtcDatetime | None
