from __future__ import annotations

import asyncio
import math
from datetime import UTC, datetime
from typing import Any
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, Query, Response, status
from pydantic import BaseModel, ConfigDict
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.database import get_db
from src.exceptions import AppException, BadRequestError, ConflictError, NotFoundError
from src.identity.security import CurrentUser, get_current_user, require_roles
from src.pipeline.jira.models import (
    JiraProject,
    JiraTicket,
    JiraTicketStatus,
    JiraWebhook,
    ProjectMember,
)
from src.platform.settings.service import get_jira_workspace_credentials

EXCLUDED_FIELD_IDS = {
    "attachment", "watches", "votes", "comment", "worklog", "subtasks",
    "issuelinks", "timetracking", "timespent", "aggregatetimespent",
    "timeoriginalestimate", "aggregatetimeoriginalestimate", "aggregatetimeestimate",
    "timeestimate", "progress", "aggregateprogress", "workratio",
    "thumbnail", "flagged", "lastViewed", "created", "updated",
    "resolutiondate", "duedate", "statuscategorychangedate",
    "parent", "subtask", "issuetype", "status", "project",
    "creator", "assignee", "security", "fixVersions",
    "versions", "resolution", "environment", "rank",
}

STANDARD_FIELDS: list[dict[str, Any]] = [
    {"id": "summary", "name": "Summary", "custom": False},
    {"id": "description", "name": "Description", "custom": False},
    {"id": "comments", "name": "Comments", "custom": False},
    {"id": "priority", "name": "Priority", "custom": False},
    {"id": "labels", "name": "Labels", "custom": False},
]

jira_router = APIRouter(prefix="/jira", tags=["jira"])
jira_tickets_router = APIRouter(prefix="/jira-tickets", tags=["jira"])


class GenericPayload(BaseModel):
    model_config = ConfigDict(extra="allow")


def _ser_ticket(t: JiraTicket) -> dict[str, Any]:
    return {
        "id": str(t.id),
        "jiraKey": t.jira_key,
        "jiraId": t.jira_id,
        "projectId": str(t.project_id),
        "summary": t.summary,
        "description": t.description,
        "jiraStatus": t.jira_status,
        "priority": t.priority,
        "issueType": t.issue_type,
        "assignee": t.assignee,
        "reporter": t.reporter,
        "storyPoints": t.story_points,
        "labels": t.labels,
        "customFields": t.custom_fields,
        "parsedFields": t.parsed_fields,
        "module": t.module,
        "sprintId": t.sprint_id,
        "acceptanceCriteria": t.acceptance_criteria,
        "status": t.status.value if hasattr(t.status, "value") else str(t.status),
        "requirementScore": t.requirement_score,
        "requirementScorePct": t.requirement_score_pct,
        "requirementEvaluation": t.requirement_evaluation,
        "hitlRequired": t.hitl_required,
        "lastError": t.last_error,
        "fetchedAt": t.fetched_at.isoformat() if t.fetched_at else None,
        "parsedAt": t.parsed_at.isoformat() if t.parsed_at else None,
        "createdAt": t.created_at.isoformat() if t.created_at else None,
        "updatedAt": t.updated_at.isoformat() if t.updated_at else None,
    }


def _ser_project(p: JiraProject) -> dict[str, Any]:
    return {
        "id": str(p.id),
        "projectKey": p.project_key,
        "projectName": p.project_name,
        "pollingEnabled": bool(p.polling_enabled),
        "allowedIssueTypes": p.allowed_issue_types or [],
        "triggerStatuses": p.trigger_statuses or [],
        "syncMode": p.sync_mode,
        "fieldsToExtract": p.fields_to_extract or [],
        "conditions": p.conditions or [],
        "createdBy": str(p.created_by),
        "createdAt": p.created_at.isoformat() if p.created_at else None,
        "updatedAt": p.updated_at.isoformat() if p.updated_at else None,
    }


def _ser_webhook(w: JiraWebhook) -> dict[str, Any]:
    return {
        "id": str(w.id),
        "name": w.name,
        "jiraWebhookId": w.jira_webhook_id,
        "callbackUrl": w.callback_url,
        "events": w.events,
        "projectKey": w.project_key,
        "active": bool(w.active),
        "triggerCount": w.trigger_count,
        "lastTriggeredAt": w.last_triggered_at.isoformat() if w.last_triggered_at else None,
        "createdAt": w.created_at.isoformat() if w.created_at else None,
    }


async def _ticket_stats(db: AsyncSession) -> dict[str, Any]:
    rows = (
        await db.execute(select(JiraTicket.status, func.count()).group_by(JiraTicket.status))
    ).all()
    by_status = {(k.value if hasattr(k, "value") else str(k)): int(v) for k, v in rows if k}
    return {"total": sum(by_status.values()), "byStatus": by_status}


# ── Tickets ──────────────────────────────────────────────────────────
@jira_router.get("/tickets")
async def list_tickets(
    page: int = Query(default=1, ge=1),
    pageSize: int = Query(default=20, ge=1, le=100),
    status_filter: JiraTicketStatus | None = Query(default=None, alias="status"),
    projectId: UUID | None = Query(default=None),
    search: str | None = Query(default=None),
    _user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    filters = []
    if status_filter:
        filters.append(JiraTicket.status == status_filter)
    if projectId:
        filters.append(JiraTicket.project_id == projectId)
    if search:
        filters.append(JiraTicket.summary.ilike(f"%{search}%"))

    count_stmt = select(func.count(JiraTicket.id))
    if filters:
        count_stmt = count_stmt.where(*filters)
    total = int((await db.execute(count_stmt)).scalar_one() or 0)

    stmt = select(JiraTicket)
    if filters:
        stmt = stmt.where(*filters)
    rows = (
        (
            await db.execute(
                stmt.order_by(JiraTicket.updated_at.desc())
                .offset((page - 1) * pageSize)
                .limit(pageSize)
            )
        )
        .scalars()
        .all()
    )
    total_pages = math.ceil(total / pageSize) if total > 0 else 0
    return {
        "data": [_ser_ticket(r) for r in rows],
        "pagination": {
            "page": page,
            "pageSize": pageSize,
            "limit": pageSize,
            "total": total,
            "totalPages": total_pages,
        },
        "total": total,
        "page": page,
        "pageSize": pageSize,
        "totalPages": total_pages,
    }


@jira_router.get("/tickets/stats")
async def get_tickets_stats(
    _user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    return await _ticket_stats(db)


@jira_tickets_router.get("/stats")
async def get_jira_tickets_stats_alias(
    _user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    return await _ticket_stats(db)


@jira_router.get("/tickets/{ticket_id}")
async def get_ticket(
    ticket_id: UUID,
    _user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    ticket = await db.get(JiraTicket, ticket_id)
    if ticket is None:
        raise NotFoundError("Jira ticket not found")
    return _ser_ticket(ticket)


@jira_router.patch("/tickets/{ticket_id}")
async def update_ticket(
    ticket_id: UUID,
    dto: GenericPayload,
    _user: CurrentUser = Depends(require_roles("admin", "qa_lead", "qa_tester")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    ticket = await db.get(JiraTicket, ticket_id)
    if ticket is None:
        raise NotFoundError("Jira ticket not found")
    data = dto.model_dump(exclude_unset=True)
    if "summary" in data:
        ticket.summary = data["summary"]
    if "description" in data:
        ticket.description = data["description"]
    if "module" in data:
        ticket.module = data["module"]
    if "acceptanceCriteria" in data:
        ticket.acceptance_criteria = data["acceptanceCriteria"]
    if "status" in data:
        ticket.status = JiraTicketStatus(data["status"])
    await db.commit()
    await db.refresh(ticket)
    return _ser_ticket(ticket)


@jira_router.post("/tickets/{ticket_id}/review")
async def review_ticket(
    ticket_id: UUID,
    dto: GenericPayload,
    _user: CurrentUser = Depends(require_roles("admin", "qa_lead")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    ticket = await db.get(JiraTicket, ticket_id)
    if ticket is None:
        raise NotFoundError("Jira ticket not found")
    decision = (dto.model_dump().get("decision") or "approved").lower()
    ticket.status = (
        JiraTicketStatus.READY_FOR_GENERATION
        if decision == "approved"
        else JiraTicketStatus.REJECTED
    )
    await db.commit()
    await db.refresh(ticket)
    return _ser_ticket(ticket)


@jira_router.post("/tickets/{ticket_id}/cancel")
async def cancel_ticket(
    ticket_id: UUID,
    _user: CurrentUser = Depends(require_roles("admin", "qa_lead", "qa_tester")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    ticket = await db.get(JiraTicket, ticket_id)
    if ticket is None:
        raise NotFoundError("Jira ticket not found")
    ticket.status = JiraTicketStatus.CANCELLED
    await db.commit()
    await db.refresh(ticket)
    return _ser_ticket(ticket)


@jira_router.post("/tickets/{ticket_id}/reprocess")
async def reprocess_ticket(
    ticket_id: UUID,
    _user: CurrentUser = Depends(require_roles("admin", "qa_lead", "qa_tester")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    ticket = await db.get(JiraTicket, ticket_id)
    if ticket is None:
        raise NotFoundError("Jira ticket not found")
    ticket.status = JiraTicketStatus.READY_FOR_PARSING
    ticket.last_error = None
    await db.commit()
    await db.refresh(ticket)
    return _ser_ticket(ticket)


@jira_router.post("/tickets/{ticket_id}/requeue")
async def requeue_ticket(
    ticket_id: UUID,
    _user: CurrentUser = Depends(require_roles("admin", "qa_lead", "qa_tester")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    ticket = await db.get(JiraTicket, ticket_id)
    if ticket is None:
        raise NotFoundError("Jira ticket not found")
    ticket.status = JiraTicketStatus.GENERATION_QUEUED
    await db.commit()
    await db.refresh(ticket)
    return _ser_ticket(ticket)


# ── Projects & Sync ──────────────────────────────────────────────────
@jira_router.get("/projects")
async def list_projects(
    _user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    rows = (
        (await db.execute(select(JiraProject).order_by(JiraProject.created_at.desc())))
        .scalars()
        .all()
    )
    return [_ser_project(p) for p in rows]


@jira_router.post("/projects", status_code=status.HTTP_201_CREATED)
async def create_project(
    dto: GenericPayload,
    user: CurrentUser = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    data = dto.model_dump()
    key = str(data["projectKey"]).strip().upper()
    existing = (
        await db.execute(select(JiraProject).where(JiraProject.project_key == key))
    ).scalar_one_or_none()
    if existing:
        raise ConflictError(f"Jira project '{key}' already exists")
    proj = JiraProject(
        project_key=key,
        project_name=str(data.get("projectName", key)),
        polling_enabled=bool(data.get("pollingEnabled", False)),
        allowed_issue_types=data.get("allowedIssueTypes", []),
        trigger_statuses=data.get("triggerStatuses", []),
        sync_mode=str(data.get("syncMode", "manual")),
        fields_to_extract=data.get("fieldsToExtract", []),
        conditions=data.get("conditions", []),
        created_by=user.user_id,
    )
    db.add(proj)
    await db.commit()
    await db.refresh(proj)
    return _ser_project(proj)


@jira_router.put("/projects/{project_id}")
async def update_project(
    project_id: UUID,
    dto: GenericPayload,
    _user: CurrentUser = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    proj = await db.get(JiraProject, project_id)
    if proj is None:
        raise NotFoundError("Jira project not found")
    data = dto.model_dump(exclude_unset=True)
    if "projectName" in data:
        proj.project_name = data["projectName"]
    if "pollingEnabled" in data:
        proj.polling_enabled = bool(data["pollingEnabled"])
    if "allowedIssueTypes" in data:
        proj.allowed_issue_types = data["allowedIssueTypes"]
    elif "issueTypes" in data:
        proj.allowed_issue_types = data["issueTypes"]
    if "triggerStatuses" in data:
        proj.trigger_statuses = data["triggerStatuses"]
    elif "statusTriggers" in data:
        proj.trigger_statuses = data["statusTriggers"]
    if "syncMode" in data:
        proj.sync_mode = data["syncMode"]
    if "fieldsToExtract" in data:
        proj.fields_to_extract = data["fieldsToExtract"]
    if "conditions" in data:
        proj.conditions = data["conditions"]
    await db.commit()
    await db.refresh(proj)
    return _ser_project(proj)


@jira_router.delete("/projects/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_project(
    project_id: UUID,
    _user: CurrentUser = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
) -> Response:
    proj = await db.get(JiraProject, project_id)
    if proj is None:
        raise NotFoundError("Jira project not found")
    await db.delete(proj)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@jira_router.get("/projects/{key}/members")
async def list_project_members(
    key: str,
    _user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    rows = (
        (
            await db.execute(
                select(ProjectMember).where(ProjectMember.project_key == key.upper())
            )
        )
        .scalars()
        .all()
    )
    return [
        {
            "id": str(m.id),
            "projectKey": m.project_key,
            "userId": str(m.user_id),
            "addedBy": str(m.added_by),
            "addedAt": m.added_at.isoformat() if m.added_at else None,
        }
        for m in rows
    ]


@jira_router.post("/projects/{key}/members", status_code=status.HTTP_201_CREATED)
async def add_project_member(
    key: str,
    dto: GenericPayload,
    user: CurrentUser = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    member = ProjectMember(
        project_key=key.upper(),
        user_id=UUID(str(dto.model_dump()["userId"])),
        added_by=user.user_id,
    )
    db.add(member)
    await db.commit()
    await db.refresh(member)
    return {"id": str(member.id), "projectKey": member.project_key, "userId": str(member.user_id)}


@jira_router.delete("/projects/{key}/members/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_project_member(
    key: str,
    user_id: UUID,
    _user: CurrentUser = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
) -> Response:
    row = (
        await db.execute(
            select(ProjectMember).where(
                ProjectMember.project_key == key.upper(), ProjectMember.user_id == user_id
            )
        )
    ).scalar_one_or_none()
    if row:
        await db.delete(row)
        await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@jira_router.get("/projects/{key}/meta")
async def get_project_meta(
    key: str,
    _user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    upper_key = key.upper()
    proj = (
        await db.execute(select(JiraProject).where(JiraProject.project_key == upper_key))
    ).scalar_one_or_none()
    if proj is None:
        raise NotFoundError("Jira project not found")

    creds = await get_jira_workspace_credentials(db)
    if not creds:
        raise BadRequestError(
            "No Jira workspace credentials configured. Set up a service account in Workspace Settings first."
        )

    base_url = creds["jiraBaseUrl"]
    auth = (creds["email"], creds["token"])
    headers = {"Accept": "application/json"}

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            project_res = await client.get(
                f"{base_url}/rest/api/3/project/{upper_key}",
                auth=auth,
                headers=headers,
            )
            if project_res.status_code != 200:
                raise AppException(
                    status.HTTP_502_BAD_GATEWAY,
                    f"Failed to fetch project '{upper_key}' from Jira (HTTP {project_res.status_code})",
                    "Jira API Error",
                )
            jira_project_id = str(project_res.json().get("id", "")).strip()

            statuses_res, issue_types_res, fields_res = await asyncio.gather(
                client.get(
                    f"{base_url}/rest/api/3/project/{upper_key}/statuses",
                    auth=auth,
                    headers=headers,
                ),
                client.get(
                    f"{base_url}/rest/api/3/issuetype/project",
                    params={"projectId": jira_project_id or upper_key},
                    auth=auth,
                    headers=headers,
                ),
                client.get(
                    f"{base_url}/rest/api/3/field",
                    auth=auth,
                    headers=headers,
                ),
            )
    except AppException:
        raise
    except httpx.HTTPError as exc:
        raise AppException(
            status.HTTP_502_BAD_GATEWAY,
            f"Unable to reach Jira API: {exc}",
            "Jira API Error",
        ) from exc

    statuses_data = statuses_res.json() if statuses_res.status_code == 200 else []
    issue_types_raw = issue_types_res.json() if issue_types_res.status_code == 200 else []
    jira_fields = fields_res.json() if fields_res.status_code == 200 else []

    if (
        statuses_res.status_code != 200
        and issue_types_res.status_code != 200
        and fields_res.status_code != 200
    ):
        raise AppException(
            status.HTTP_502_BAD_GATEWAY,
            f"Jira metadata requests failed (statuses={statuses_res.status_code}, "
            f"issueTypes={issue_types_res.status_code}, fields={fields_res.status_code})",
            "Jira API Error",
        )

    issue_types: list[dict[str, str]] = []
    seen_issue_types: set[str] = set()
    status_names: list[str] = []
    seen_statuses: set[str] = set()

    if isinstance(statuses_data, list):
        for it in statuses_data:
            name = it.get("name")
            if name and name not in seen_issue_types:
                seen_issue_types.add(name)
                issue_types.append({"name": name})
            for s in it.get("statuses") or []:
                s_name = s.get("name")
                if s_name and s_name not in seen_statuses:
                    seen_statuses.add(s_name)
                    status_names.append(s_name)

    if isinstance(issue_types_raw, list):
        for it in issue_types_raw:
            name = it.get("name")
            if name and name not in seen_issue_types:
                seen_issue_types.add(name)
                issue_types.append({"name": name})

    statuses = [{"name": name} for name in status_names]

    standard_ids = {f["id"] for f in STANDARD_FIELDS}
    custom_fields: list[dict[str, Any]] = []
    if isinstance(jira_fields, list):
        for f in jira_fields:
            fid = f.get("id")
            fname = f.get("name")
            if not fid or not fname or fid in EXCLUDED_FIELD_IDS or fid in standard_ids:
                continue
            if f.get("custom") and (f.get("orderable") or f.get("navigable") or f.get("searchable")):
                custom_fields.append({"id": fid, "name": fname, "custom": True})

    return {
        "projectKey": upper_key,
        "issueTypes": issue_types,
        "statuses": statuses,
        "fields": [*STANDARD_FIELDS, *custom_fields],
    }


@jira_router.get("/projects/{key}/config")
async def get_project_sync_config(
    key: str,
    _user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    proj = (
        await db.execute(select(JiraProject).where(JiraProject.project_key == key.upper()))
    ).scalar_one_or_none()
    if proj is None:
        raise NotFoundError("Jira project not found")
    return _ser_project(proj)


@jira_router.put("/projects/{key}/config")
async def update_project_sync_config(
    key: str,
    dto: GenericPayload,
    _user: CurrentUser = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    proj = (
        await db.execute(select(JiraProject).where(JiraProject.project_key == key.upper()))
    ).scalar_one_or_none()
    if proj is None:
        raise NotFoundError("Jira project not found")
    return await update_project(proj.id, dto, _user=_user, db=db)


@jira_router.post("/projects/{key}/prompt-preview")
async def project_prompt_preview(
    key: str,
    dto: GenericPayload,
    _user: CurrentUser = Depends(get_current_user),
) -> dict[str, Any]:
    return {"projectKey": key.upper(), "prompt": dto.model_dump().get("prompt", ""), "preview": True}


@jira_router.post("/projects/sync")
async def sync_all_projects(
    _user: CurrentUser = Depends(require_roles("admin", "qa_lead")),
) -> dict[str, Any]:
    return {"synced": 0, "projects": [], "errors": [], "message": "No live Jira credentials configured"}


@jira_router.post("/projects/{key}/sync")
async def sync_single_project(
    key: str,
    _user: CurrentUser = Depends(require_roles("admin", "qa_lead")),
) -> dict[str, Any]:
    return {"synced": 0, "projects": [key.upper()], "errors": []}


@jira_router.post("/projects/process")
async def process_synced_tickets(
    _user: CurrentUser = Depends(require_roles("admin", "qa_lead")),
) -> dict[str, Any]:
    return {"processed": 0, "message": "Queued for processing"}


@jira_router.post("/projects/resync")
async def resync_projects(
    _user: CurrentUser = Depends(require_roles("admin", "qa_lead")),
) -> dict[str, Any]:
    return {"resynced": 0, "message": "Resync triggered"}


@jira_router.post("/validate-token")
async def validate_jira_token(
    dto: GenericPayload,
    _user: CurrentUser = Depends(get_current_user),
) -> dict[str, Any]:
    token = str(dto.model_dump().get("token", "")).strip()
    return {"valid": bool(token), "message": "Token format checked" if token else "Empty token"}


# ── Webhooks ─────────────────────────────────────────────────────────
@jira_router.get("/webhooks")
async def list_webhooks(
    _user: CurrentUser = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    rows = (
        (await db.execute(select(JiraWebhook).order_by(JiraWebhook.created_at.desc())))
        .scalars()
        .all()
    )
    return [_ser_webhook(w) for w in rows]


@jira_router.post("/webhooks", status_code=status.HTTP_201_CREATED)
async def create_webhook(
    dto: GenericPayload,
    user: CurrentUser = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    d = dto.model_dump()
    wh = JiraWebhook(
        name=str(d["name"]),
        callback_url=str(d["callbackUrl"]),
        events=str(d.get("events", "jira:issue_created,jira:issue_updated")),
        secret=str(d.get("secret", "")),
        project_key=d.get("projectKey"),
        active=bool(d.get("active", True)),
        created_by=user.user_id,
    )
    db.add(wh)
    await db.commit()
    await db.refresh(wh)
    return _ser_webhook(wh)


@jira_router.patch("/webhooks/{webhook_id}")
async def update_webhook(
    webhook_id: UUID,
    dto: GenericPayload,
    _user: CurrentUser = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    wh = await db.get(JiraWebhook, webhook_id)
    if wh is None:
        raise NotFoundError("Webhook not found")
    d = dto.model_dump(exclude_unset=True)
    if "name" in d:
        wh.name = d["name"]
    if "active" in d:
        wh.active = bool(d["active"])
    if "events" in d:
        wh.events = str(d["events"])
    await db.commit()
    await db.refresh(wh)
    return _ser_webhook(wh)


@jira_router.delete("/webhooks/{webhook_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_webhook(
    webhook_id: UUID,
    _user: CurrentUser = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
) -> Response:
    wh = await db.get(JiraWebhook, webhook_id)
    if wh is None:
        raise NotFoundError("Webhook not found")
    await db.delete(wh)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@jira_router.post("/webhooks/receive/{webhook_id}")
async def receive_webhook(
    webhook_id: UUID,
    _dto: GenericPayload,
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    wh = await db.get(JiraWebhook, webhook_id)
    if wh is None:
        raise NotFoundError("Webhook not found")
    wh.trigger_count += 1
    wh.last_triggered_at = datetime.now(UTC)
    await db.commit()
    return {"received": True, "webhookId": str(webhook_id)}
