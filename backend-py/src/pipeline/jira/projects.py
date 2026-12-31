"""The Jira projects that ReqForce downloads, their settings and who may see them."""

from __future__ import annotations

import asyncio
from collections import defaultdict
from uuid import UUID

import httpx
from sqlalchemy import ColumnElement, delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.exceptions import ConflictError, NotFoundError
from src.identity.users.models import User, UserRole, UserStatus
from src.pipeline.jira.client import (
    check_project_is_visible,
    list_fields,
    list_jira_projects,
    project_statuses,
)
from src.pipeline.jira.models import JiraProject, JiraTicket, ProjectMember
from src.pipeline.jira.polling import get_polling
from src.pipeline.jira.schemas import (
    AvailableProject,
    ConnectionResponse,
    CreateProjectRequest,
    JiraField,
    PersonResponse,
    ProjectChoices,
    ProjectResponse,
    UpdateProjectRequest,
)
from src.pipeline.jira.sync import require_jira_credentials
from src.platform.settings.service import get_jira_workspace_config

STANDARD_FIELDS = [
    JiraField(id=field_id, name=field_id.capitalize(), custom=False)
    for field_id in ("summary", "description", "comments", "priority", "labels")
]
RESTRICTED_ROLES = (UserRole.QA_TESTER, UserRole.VIEWER)


async def get_connection(db: AsyncSession) -> ConnectionResponse:
    config, polling = await get_jira_workspace_config(db), await get_polling(db)
    return ConnectionResponse(
        address=config.jira_base_url,
        isConfigured=config.is_configured,
        **polling.model_dump(),
    )


async def list_projects(
    db: AsyncSession, where: ColumnElement[bool]
) -> list[ProjectResponse]:
    ticket_count = (
        select(func.count(JiraTicket.id))
        .where(JiraTicket.project_id == JiraProject.id)
        .correlate(JiraProject)
        .scalar_subquery()
    )
    rows = await db.execute(
        select(JiraProject, ticket_count).where(where).order_by(JiraProject.project_name)
    )
    return [
        ProjectResponse.model_validate(project).model_copy(update={"ticket_count": count})
        for project, count in rows
    ]


async def _read_back(db: AsyncSession, project_id: UUID) -> ProjectResponse:
    [project] = await list_projects(db, JiraProject.id == project_id)
    return project


async def available_projects(db: AsyncSession, jira: httpx.AsyncClient) -> list[AvailableProject]:
    """The projects in Jira that are not in ReqForce yet."""
    found = await list_jira_projects(jira, await require_jira_credentials(db))
    added = set((await db.scalars(select(JiraProject.project_key))).all())
    return [
        AvailableProject(key=project["key"], name=project["name"])
        for project in found
        if project["key"] not in added
    ]


async def project_choices(
    db: AsyncSession, jira: httpx.AsyncClient, key: str
) -> ProjectChoices:
    credentials = await require_jira_credentials(db)
    await check_project_is_visible(jira, credentials, key)
    types, fields = await asyncio.gather(
        project_statuses(jira, credentials, key), list_fields(jira, credentials)
    )
    custom = [
        JiraField(id=field["id"], name=field["name"], custom=True)
        for field in fields
        if field.get("custom")
    ]
    return ProjectChoices(
        issue_types=sorted({issue_type["name"] for issue_type in types}),
        # In the order of the workflow
        statuses=list(
            dict.fromkeys(status["name"] for issue_type in types for status in issue_type["statuses"])
        ),
        fields=[*STANDARD_FIELDS, *sorted(custom, key=lambda field: field.name.lower())],
    )


async def list_people(db: AsyncSession) -> list[PersonResponse]:
    memberships: dict[UUID, list[str]] = defaultdict(list)
    for member in await db.scalars(select(ProjectMember).order_by(ProjectMember.project_key)):
        memberships[member.user_id].append(member.project_key)
    people = await db.scalars(
        select(User)
        .where(User.role.in_(RESTRICTED_ROLES), User.status != UserStatus.DELETED)
        .order_by(User.name, User.email)
    )
    return [
        PersonResponse(
            id=person.id,
            name=person.name,
            email=person.email,
            role=person.role,
            projects=memberships[person.id],
        )
        for person in people
    ]


async def _set_members(
    db: AsyncSession, project_key: str, user_ids: list[UUID], changed_by: UUID
) -> None:
    people = await list_people(db)
    if unknown := set(user_ids) - {person.id for person in people}:
        raise NotFoundError(f"There is no tester or viewer with the ID {min(unknown)}")
    before = {person.id for person in people if project_key in person.projects}
    for member in await db.scalars(
        select(ProjectMember).where(
            ProjectMember.project_key == project_key,
            ProjectMember.user_id.in_(before - set(user_ids)),
        )
    ):
        # One by one, so that the audit log names each person
        await db.delete(member)
    db.add_all(
        ProjectMember(project_key=project_key, user_id=user_id, added_by=changed_by)
        for user_id in set(user_ids) - before
    )


def _apply(project: JiraProject, dto: UpdateProjectRequest) -> None:
    changes = dto.model_dump(
        mode="json",
        by_alias=False,
        exclude_unset=True,
        exclude_none=True,
        exclude={"member_ids", "project_key"},
    )
    for name, value in changes.items():
        setattr(project, name, value)


async def create_project(
    db: AsyncSession, dto: CreateProjectRequest, user_id: UUID
) -> ProjectResponse:
    key = dto.project_key
    if await db.scalar(select(JiraProject.id).where(JiraProject.project_key == key)):
        raise ConflictError(f"The project {key} is already in ReqForce")
    project = JiraProject(
        project_key=key, project_name=key, polling_enabled=True, created_by=user_id
    )
    _apply(project, dto)
    db.add(project)
    await _set_members(db, key, dto.member_ids, user_id)
    await db.commit()
    return await _read_back(db, project.id)


async def update_project(
    db: AsyncSession, project: JiraProject, dto: UpdateProjectRequest, user_id: UUID
) -> ProjectResponse:
    _apply(project, dto)
    if "member_ids" in dto.model_fields_set:
        await _set_members(db, project.project_key, dto.member_ids, user_id)
    await db.commit()
    return await _read_back(db, project.id)


async def remove_project(db: AsyncSession, project: JiraProject) -> None:
    """The tickets stay, and come back when the project is added again."""
    await db.execute(delete(ProjectMember).where(ProjectMember.project_key == project.project_key))
    await db.delete(project)
    await db.commit()
