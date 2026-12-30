from __future__ import annotations

import asyncio
from datetime import UTC, datetime
from typing import Annotated, Any
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, Query, Response, status
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, ConfigDict
from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from src.dependencies import Db, Lead, Tester, User
from src.exceptions import AppException, BadRequestError, ConflictError, NotFoundError
from src.identity.security import CurrentUser, require_roles
from src.langfuse_client import get_system_prompt
from src.pipeline import lifecycle
from src.pipeline.generator.jobs import close_job, ensure_job, send_generation
from src.pipeline.intake import resync_and_process, sync_and_process
from src.pipeline.jira import tickets
from src.pipeline.jira.dependencies import (
    ProjectFilter,
    TicketFilter,
    get_jira_client,
    visible_project,
    visible_ticket,
)
from src.pipeline.jira.models import (
    JiraProject,
    JiraTicket,
    JiraWebhook,
    ProjectMember,
)
from src.pipeline.jira.polling import get_polling, set_polling_interval
from src.pipeline.jira.prompt_preview import fetch_sample_issue, jira_field_ids, render_preview
from src.pipeline.jira.schemas import (
    AddProjectMemberRequest,
    FieldAssignment,
    PollingResponse,
    PromptPreviewRequest,
    PromptPreviewResponse,
    ResyncRequest,
    SyncResult,
    TicketDetailResponse,
    TicketFilters,
    TicketListResponse,
    TicketStatsResponse,
    UpdatePollingRequest,
)
from src.pipeline.jira.sync import require_jira_credentials
from src.pipeline.queue import send
from src.pipeline.tasks import process_ticket
from src.platform.llm.dependencies import Llm
from src.workspace.hitl.decisions import decide
from src.workspace.hitl.reviews import end_obsolete_reviews
from src.workspace.hitl.schemas import DecisionRequest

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


def _ser_project(p: JiraProject, ticket_count: int | None = None) -> dict[str, Any]:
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
        **({} if ticket_count is None else {"ticketCount": ticket_count}),
        "lastSyncedAt": p.last_synced_at.isoformat() if p.last_synced_at else None,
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


# ── Tickets ──────────────────────────────────────────────────────────
@jira_router.get("/tickets")
async def list_tickets(
    filters: Annotated[TicketFilters, Query()], visible: TicketFilter, db: Db
) -> TicketListResponse:
    return await tickets.list_tickets(db, visible, filters)


@jira_router.get("/tickets/stats")
@jira_tickets_router.get("/stats")
async def get_tickets_stats(
    visible: TicketFilter, visible_projects: ProjectFilter, db: Db
) -> TicketStatsResponse:
    return await tickets.ticket_stats(db, visible, visible_projects)


@jira_router.get("/tickets/{ticket_id}")
async def get_ticket(
    ticket: Annotated[JiraTicket, Depends(visible_ticket)], db: Db
) -> TicketDetailResponse:
    return await tickets.ticket_detail(db, ticket)


@jira_router.patch("/tickets/{ticket_id}")
async def update_ticket(
    dto: GenericPayload,
    _user: Annotated[CurrentUser, Depends(require_roles("admin", "qa_lead", "qa_tester"))],
    ticket: Annotated[JiraTicket, Depends(visible_ticket)],
    db: Db,
) -> TicketDetailResponse:
    data = dto.model_dump(exclude_unset=True)
    if "summary" in data:
        ticket.summary = data["summary"]
    if "description" in data:
        ticket.description = data["description"]
    if "module" in data:
        ticket.module = data["module"]
    if "acceptanceCriteria" in data:
        ticket.acceptance_criteria = data["acceptanceCriteria"]
    await db.commit()
    await db.refresh(ticket)
    return await tickets.ticket_detail(db, ticket)


async def _saved(db: AsyncSession, ticket: JiraTicket) -> TicketDetailResponse:
    await db.commit()
    await db.refresh(ticket)
    return await tickets.ticket_detail(db, ticket)


async def _generate(db: AsyncSession, ticket: JiraTicket, user: User) -> TicketDetailResponse:
    await ensure_job(db, ticket, user.user_id)
    saved = await _saved(db, ticket)
    await send_generation([ticket.id], user.user_id)
    return saved


@jira_router.post("/tickets/{ticket_id}/review")
async def review_ticket(
    dto: DecisionRequest,
    user: Lead,
    ticket: Annotated[JiraTicket, Depends(visible_ticket)],
    db: Db,
) -> TicketDetailResponse:
    """An approved ticket goes on to the generation of its test cases."""
    await decide(db, ticket, user, dto)
    await db.refresh(ticket)
    return await tickets.ticket_detail(db, ticket)


@jira_router.post("/tickets/{ticket_id}/cancel")
async def cancel_ticket(
    _user: Tester, ticket: Annotated[JiraTicket, Depends(visible_ticket)], db: Db
) -> TicketDetailResponse:
    lifecycle.cancel(ticket)
    await close_job(db, ticket.id)
    await end_obsolete_reviews(db)
    return await _saved(db, ticket)


@jira_router.post("/tickets/{ticket_id}/reprocess")
async def reprocess_ticket(
    user: Tester, ticket: Annotated[JiraTicket, Depends(visible_ticket)], db: Db, llm: Llm
) -> TicketDetailResponse:
    """Clears the results and sends the ticket to the worker."""
    await llm.require_key(user.user_id)
    lifecycle.reprocess(ticket)
    saved = await _saved(db, ticket)
    await send(process_ticket, [ticket.id], user.user_id)
    return saved


@jira_router.post("/tickets/{ticket_id}/requeue")
async def requeue_ticket(
    user: Tester, ticket: Annotated[JiraTicket, Depends(visible_ticket)], db: Db
) -> TicketDetailResponse:
    lifecycle.requeue(ticket)
    return await _generate(db, ticket, user)


# ── Projects & Sync ──────────────────────────────────────────────────
@jira_router.get("/projects")
async def list_projects(
    visible: ProjectFilter,
    db: Db,
) -> list[dict[str, Any]]:
    ticket_count = (
        select(func.count(JiraTicket.id))
        .where(JiraTicket.project_id == JiraProject.id)
        .correlate(JiraProject)
        .scalar_subquery()
    )
    rows = await db.execute(
        select(JiraProject, ticket_count).where(visible).order_by(JiraProject.created_at.desc())
    )
    return [_ser_project(row[0], row[1]) for row in rows]


@jira_router.post("/projects", status_code=status.HTTP_201_CREATED)
async def create_project(
    dto: GenericPayload,
    user: Annotated[CurrentUser, Depends(require_roles("admin"))],
    db: Db,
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
    _user: Annotated[CurrentUser, Depends(require_roles("admin"))],
    db: Db,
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
    _user: Annotated[CurrentUser, Depends(require_roles("admin"))],
    db: Db,
) -> Response:
    proj = await db.get(JiraProject, project_id)
    if proj is None:
        raise NotFoundError("Jira project not found")
    await db.delete(proj)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@jira_router.get("/projects/{key}/members")
async def list_project_members(
    proj: Annotated[JiraProject, Depends(visible_project)],
    db: Db,
) -> list[dict[str, Any]]:
    rows = (
        (
            await db.execute(
                select(ProjectMember)
                .where(ProjectMember.project_key == proj.project_key)
                .order_by(ProjectMember.added_at)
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
    dto: AddProjectMemberRequest,
    user: Annotated[CurrentUser, Depends(require_roles("admin"))],
    proj: Annotated[JiraProject, Depends(visible_project)],
    db: Db,
) -> dict[str, Any]:
    await db.execute(
        insert(ProjectMember)
        .values(project_key=proj.project_key, user_id=dto.userId, added_by=user.user_id)
        .on_conflict_do_nothing()
    )
    await db.commit()
    member = (
        await db.execute(
            select(ProjectMember).where(
                ProjectMember.project_key == proj.project_key,
                ProjectMember.user_id == dto.userId,
            )
        )
    ).scalar_one()
    return {"id": str(member.id), "projectKey": member.project_key, "userId": str(member.user_id)}


@jira_router.delete("/projects/{key}/members/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_project_member(
    key: str,
    user_id: UUID,
    _user: Annotated[CurrentUser, Depends(require_roles("admin"))],
    db: Db,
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
    proj: Annotated[JiraProject, Depends(visible_project)],
    db: Db,
) -> dict[str, Any]:
    upper_key = proj.project_key

    creds = await require_jira_credentials(db)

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
    proj: Annotated[JiraProject, Depends(visible_project)],
) -> dict[str, Any]:
    return _ser_project(proj)


@jira_router.put("/projects/{key}/config")
async def update_project_sync_config(
    dto: GenericPayload,
    _user: Annotated[CurrentUser, Depends(require_roles("admin"))],
    proj: Annotated[JiraProject, Depends(visible_project)],
    db: Db,
) -> dict[str, Any]:
    return await update_project(proj.id, dto, _user=_user, db=db)


@jira_router.post("/projects/{key}/prompt-preview")
async def project_prompt_preview(
    dto: PromptPreviewRequest,
    _user: Annotated[CurrentUser, Depends(require_roles("admin"))],
    proj: Annotated[JiraProject, Depends(visible_project)],
    jira: Annotated[httpx.AsyncClient, Depends(get_jira_client)],
    db: Db,
) -> PromptPreviewResponse:
    assignments = dto.fieldsToExtract
    if assignments is None:
        assignments = [FieldAssignment.model_validate(a) for a in proj.fields_to_extract if isinstance(a, dict)]
    credentials = await require_jira_credentials(db)
    issue = await fetch_sample_issue(jira, credentials, proj, jira_field_ids(assignments))
    system_prompt = await run_in_threadpool(get_system_prompt, "requirement_parser_system")
    return render_preview(proj.project_key, assignments, issue, system_prompt["prompt"])


@jira_router.get("/polling")
async def read_polling(
    _user: Annotated[CurrentUser, Depends(require_roles("admin"))],
    db: Db,
) -> PollingResponse:
    return await get_polling(db)


@jira_router.put("/polling")
async def update_polling(
    dto: UpdatePollingRequest,
    user: Annotated[CurrentUser, Depends(require_roles("admin"))],
    db: Db,
) -> PollingResponse:
    return await set_polling_interval(db, dto.intervalMinutes, user)


@jira_router.post("/projects/sync")
async def sync_all_projects(
    user: Annotated[CurrentUser, Depends(require_roles("admin", "qa_lead"))],
    jira: Annotated[httpx.AsyncClient, Depends(get_jira_client)],
    db: Db,
) -> SyncResult:
    projects = (
        (await db.execute(select(JiraProject).order_by(JiraProject.project_key))).scalars().all()
    )
    if not projects:
        raise BadRequestError("Add a Jira project before you sync")
    return await sync_and_process(db, jira, projects, user_id=user.user_id)


@jira_router.post("/projects/{key}/sync")
async def sync_single_project(
    user: Annotated[CurrentUser, Depends(require_roles("admin", "qa_lead"))],
    proj: Annotated[JiraProject, Depends(visible_project)],
    jira: Annotated[httpx.AsyncClient, Depends(get_jira_client)],
    db: Db,
) -> SyncResult:
    return await sync_and_process(db, jira, [proj], user_id=user.user_id)


@jira_router.post("/projects/resync")
async def resync_selected_tickets(
    dto: ResyncRequest,
    user: Lead,
    visible: TicketFilter,
    jira: Annotated[httpx.AsyncClient, Depends(get_jira_client)],
    db: Db,
) -> SyncResult:
    return await resync_and_process(db, jira, dto.ticket_ids, visible, user.user_id)


@jira_router.post("/validate-token")
async def validate_jira_token(
    dto: GenericPayload,
    _user: User,
) -> dict[str, Any]:
    token = str(dto.model_dump().get("token", "")).strip()
    return {"valid": bool(token), "message": "Token format checked" if token else "Empty token"}


# ── Webhooks ─────────────────────────────────────────────────────────
@jira_router.get("/webhooks")
async def list_webhooks(
    _user: Annotated[CurrentUser, Depends(require_roles("admin"))],
    db: Db,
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
    user: Annotated[CurrentUser, Depends(require_roles("admin"))],
    db: Db,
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
    _user: Annotated[CurrentUser, Depends(require_roles("admin"))],
    db: Db,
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
    _user: Annotated[CurrentUser, Depends(require_roles("admin"))],
    db: Db,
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
    db: Db,
) -> dict[str, Any]:
    wh = await db.get(JiraWebhook, webhook_id)
    if wh is None:
        raise NotFoundError("Webhook not found")
    wh.trigger_count += 1
    wh.last_triggered_at = datetime.now(UTC)
    await db.commit()
    return {"received": True, "webhookId": str(webhook_id)}
