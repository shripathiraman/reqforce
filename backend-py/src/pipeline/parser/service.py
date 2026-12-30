"""Turn a ticket into a structured requirement."""

from __future__ import annotations

from typing import Any

from src.pipeline.jira.client import description_text
from src.pipeline.jira.models import JiraProject, JiraTicket
from src.pipeline.jira.prompt import DEFAULT_FIELDS, ticket_prompt
from src.pipeline.jira.schemas import FieldAssignment
from src.pipeline.jira.sync import jira_columns, mapped_fields
from src.pipeline.parser.schemas import ParsedRequirement, StoredRequirement
from src.platform.llm.agent import UNTRUSTED_INPUT, Agent, load_prompt, provenance
from src.platform.llm.service import LlmCall, LlmService

PARSER = Agent(
    id="requirement-parser",
    version="2",
    workflow="requirementParsing",
    prompt_name="requirement_parser_system",
)


def _criteria(ticket: JiraTicket, project: JiraProject | None) -> list[str]:
    """Those in ReqForce, or those in Jira after a new start has cleared the parser's."""
    if ticket.acceptance_criteria is not None or project is None:
        return ticket.acceptance_criteria or []
    fields = (ticket.raw_content or {}).get("fields") or {}
    return jira_columns(fields, mapped_fields(project))["acceptance_criteria"] or []


def _column_values(ticket: JiraTicket, project: JiraProject | None) -> dict[str, Any]:
    """The fields that people and skip conditions name by their ReqForce name."""
    points = ticket.story_points
    return {
        "summary": ticket.summary,
        "description": description_text(ticket.description),
        "acceptanceCriteria": _criteria(ticket, project),
        "priority": ticket.priority,
        "labels": ticket.labels or [],
        # 3 and not 3.0, as Jira shows it
        "storyPoints": f"{points:g}" if points is not None else None,
    }


def skip_reason(ticket: JiraTicket, project: JiraProject | None) -> str | None:
    if project is None:
        return None
    allowed = project.trigger_statuses
    if allowed and ticket.jira_status and ticket.jira_status not in allowed:
        return f"Jira status {ticket.jira_status} is not a trigger status"
    values = _column_values(ticket, project)
    for condition in project.conditions:
        field, target = condition.get("field"), str(condition.get("value") or "")
        if field in values and (reason := _match(condition.get("operator"), values[field], target)):
            return f'label "{target}" present' if reason == "hasLabel" else f"{field} {reason}"
    return None


def _match(operator: str | None, value: Any, target: str) -> str | None:
    text = ",".join(map(str, value)) if isinstance(value, list) else str(value or "")
    matches = {
        "isEmpty": (not text, "is empty"),
        "isNotEmpty": (bool(text), "is not empty"),
        "equals": (text == target, f'equals "{target}"'),
        "notEquals": (text != target, f'not equals "{target}"'),
        "contains": (target in text, f'contains "{target}"'),
        "hasLabel": (isinstance(value, list) and target in value, "hasLabel"),
    }
    matched, reason = matches.get(operator or "", (False, ""))
    return reason if matched else None


def build_prompt(ticket: JiraTicket, project: JiraProject | None) -> str:
    assignments = [
        FieldAssignment.model_validate(field)
        for field in (project.fields_to_extract if project else [])
        if isinstance(field, dict)
    ] or [FieldAssignment(id=name, role="primary") for name in (*DEFAULT_FIELDS, "acceptanceCriteria")]
    raw = (ticket.raw_content or {}).get("fields") or {}
    columns = _column_values(ticket, project)

    def value(field: FieldAssignment) -> Any:
        # Before what Jira sent, because people can edit these in ReqForce
        column = field.mapTo or field.id
        if column in columns:
            return columns[column]
        return raw.get("comment" if field.id == "comments" else field.id)

    prompt, _ = ticket_prompt(ticket.jira_key, ticket.summary, assignments, value)
    return prompt


async def parse(
    llm: LlmService,
    call: LlmCall,
    ticket: JiraTicket,
    project: JiraProject | None,
    job_id: str | None,
) -> StoredRequirement:
    prompt = await load_prompt(PARSER.prompt_name)
    requirement, result = await llm.complete_structured(
        call, f"{prompt.text}\n\n{UNTRUSTED_INPUT}", build_prompt(ticket, project), ParsedRequirement
    )
    return StoredRequirement(
        **requirement.model_dump(),
        story_id=ticket.jira_key,
        provenance=provenance(
            PARSER,
            prompt,
            result,
            issue_key=ticket.jira_key,
            issue_updated_at=ticket.jira_updated_at,
            job_id=job_id,
        ),
    )


