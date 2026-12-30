"""Who may see which Jira project, and the records that a request path names."""

from __future__ import annotations

from collections.abc import AsyncGenerator
from typing import Annotated
from uuid import UUID

import httpx
from fastapi import Depends
from sqlalchemy import ColumnElement, select, true
from sqlalchemy.ext.asyncio import AsyncSession

from src.database import get_db
from src.exceptions import NotFoundError
from src.identity.security import CurrentUser, get_current_user
from src.pipeline.jira.client import jira_connection
from src.pipeline.jira.models import JiraProject, JiraTicket, ProjectMember

UNRESTRICTED_ROLES = {"admin", "qa_lead"}

Db = Annotated[AsyncSession, Depends(get_db)]
User = Annotated[CurrentUser, Depends(get_current_user)]


def project_filter(user: User) -> ColumnElement[bool]:
    """Condition on `JiraProject`: admins and QA leads see every project, others their own."""
    if user.role in UNRESTRICTED_ROLES:
        return true()
    return JiraProject.project_key.in_(
        select(ProjectMember.project_key).where(ProjectMember.user_id == user.user_id)
    )


ProjectFilter = Annotated[ColumnElement[bool], Depends(project_filter)]


def ticket_filter(visible: ProjectFilter) -> ColumnElement[bool]:
    """The same rule as a condition on `JiraTicket`."""
    return JiraTicket.project_id.in_(select(JiraProject.id).where(visible))


TicketFilter = Annotated[ColumnElement[bool], Depends(ticket_filter)]


async def visible_project(key: str, visible: ProjectFilter, db: Db) -> JiraProject:
    project = (
        await db.execute(
            select(JiraProject).where(JiraProject.project_key == key.upper(), visible)
        )
    ).scalar_one_or_none()
    if project is None:
        raise NotFoundError("Jira project not found")
    return project


async def visible_ticket(ticket_id: UUID, visible: TicketFilter, db: Db) -> JiraTicket:
    ticket = (
        await db.execute(select(JiraTicket).where(JiraTicket.id == ticket_id, visible))
    ).scalar_one_or_none()
    if ticket is None:
        raise NotFoundError("Jira ticket not found")
    return ticket


async def get_jira_client() -> AsyncGenerator[httpx.AsyncClient, None]:
    async with jira_connection() as client:
        yield client
