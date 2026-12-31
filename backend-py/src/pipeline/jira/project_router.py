from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, status

from src.dependencies import Db, Lead
from src.pipeline.jira import projects
from src.pipeline.jira.dependencies import JiraClient, ProjectFilter, visible_project
from src.pipeline.jira.models import JiraProject
from src.pipeline.jira.schemas import (
    AvailableProject,
    ConnectionResponse,
    CreateProjectRequest,
    JiraProjectKey,
    PersonResponse,
    ProjectChoices,
    ProjectResponse,
    UpdateProjectRequest,
)

jira_projects_router = APIRouter(prefix="/jira", tags=["jira"])


@jira_projects_router.get("/connection")
async def read_connection(_user: Lead, db: Db) -> ConnectionResponse:
    return await projects.get_connection(db)


@jira_projects_router.get("/people")
async def list_people(_user: Lead, db: Db) -> list[PersonResponse]:
    """The testers and viewers, who see only the projects they are given."""
    return await projects.list_people(db)


@jira_projects_router.get("/projects")
async def list_projects(visible: ProjectFilter, db: Db) -> list[ProjectResponse]:
    return await projects.list_projects(db, visible)


@jira_projects_router.get("/projects/available")
async def list_available_projects(_user: Lead, jira: JiraClient, db: Db) -> list[AvailableProject]:
    return await projects.available_projects(db, jira)


@jira_projects_router.get("/projects/{key}/choices")
async def read_choices(
    key: JiraProjectKey, _user: Lead, jira: JiraClient, db: Db
) -> ProjectChoices:
    """Also for a project that is not added yet."""
    return await projects.project_choices(db, jira, key)


@jira_projects_router.post("/projects", status_code=status.HTTP_201_CREATED)
async def create_project(dto: CreateProjectRequest, user: Lead, db: Db) -> ProjectResponse:
    return await projects.create_project(db, dto, user.user_id)


@jira_projects_router.patch("/projects/{key}")
async def update_project(
    dto: UpdateProjectRequest,
    user: Lead,
    project: Annotated[JiraProject, Depends(visible_project)],
    db: Db,
) -> ProjectResponse:
    return await projects.update_project(db, project, dto, user.user_id)


@jira_projects_router.delete("/projects/{key}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_project(
    _user: Lead, project: Annotated[JiraProject, Depends(visible_project)], db: Db
) -> None:
    await projects.remove_project(db, project)
