from __future__ import annotations

import csv
import io
import secrets
from collections import defaultdict
from collections.abc import Sequence
from uuid import UUID

from sqlalchemy import ColumnElement, delete, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.exceptions import BadRequestError, ConflictError, NotFoundError
from src.identity.crypto import encrypt_token
from src.identity.security import CurrentUser, hash_password
from src.identity.sessions.service import end_all_sessions
from src.identity.users.dependencies import MEMBER_ROLES
from src.identity.users.models import User, UserRole, UserStatus
from src.identity.users.schemas import (
    CreateUserRequest,
    CreateUserResponse,
    PaginatedUsersResponse,
    UpdateUserRequest,
    UserFilters,
    UserResponse,
)
from src.pipeline.jira.models import JiraProject, ProjectMember
from src.schemas import paginate
from src.spreadsheet import harmless

ROLE_NAMES = {
    UserRole.ADMIN: "Admin",
    UserRole.QA_LEAD: "Lead BA",
    UserRole.QA_TESTER: "BA / QA",
    UserRole.VIEWER: "Viewer",
}


def _generate_temp_password() -> str:
    return f"ReqF!{secrets.token_urlsafe(9)}"


async def _with_projects(db: AsyncSession, users: Sequence[User]) -> list[UserResponse]:
    projects: dict[UUID, list[str]] = defaultdict(list)
    members = select(ProjectMember.user_id, ProjectMember.project_key).where(
        ProjectMember.user_id.in_([user.id for user in users])
    )
    for user_id, key in await db.execute(members.order_by(ProjectMember.project_key)):
        projects[user_id].append(key)
    return [
        UserResponse.model_validate(user).model_copy(update={"projects": projects[user.id]})
        for user in users
    ]


async def read_user(db: AsyncSession, user: User) -> UserResponse:
    [response] = await _with_projects(db, [user])
    return response


def _conditions(filters: UserFilters) -> list[ColumnElement[bool]]:
    where = [User.status != UserStatus.DELETED]
    if search := filters.search.strip():
        where.append(
            or_(
                User.name.icontains(search, autoescape=True),
                User.email.icontains(search, autoescape=True),
            )
        )
    if filters.role:
        where.append(User.role == filters.role)
    if filters.project:
        members = select(ProjectMember.user_id).where(ProjectMember.project_key == filters.project)
        where += [User.id.in_(members), User.role.in_(MEMBER_ROLES)]
    if filters.active is not None:
        is_active = User.status == UserStatus.ACTIVE
        where.append(is_active if filters.active else ~is_active)
    return where


async def list_users(db: AsyncSession, filters: UserFilters) -> PaginatedUsersResponse:
    where = _conditions(filters)
    total = await db.scalar(select(func.count(User.id)).where(*where)) or 0
    users = await db.scalars(
        select(User)
        .where(*where)
        .order_by(func.lower(User.name), User.email)
        .offset((filters.page - 1) * filters.page_size)
        .limit(filters.page_size)
    )
    return PaginatedUsersResponse(
        data=await _with_projects(db, users.all()),
        pagination=paginate(filters.page, filters.page_size, total),
        total=total,
    )


async def export_users_csv(db: AsyncSession) -> str:
    users = await db.scalars(
        select(User)
        .where(User.status != UserStatus.DELETED)
        .order_by(func.lower(User.name), User.email)
    )
    file = io.StringIO()
    writer = csv.writer(file)
    writer.writerow(["Name", "Email", "Role", "Projects", "Access", "Last sign-in", "Added on"])
    for user in await _with_projects(db, users.all()):
        signed_in = user.last_signed_in_at
        writer.writerow(
            [
                harmless(user.name),
                harmless(user.email),
                ROLE_NAMES[user.role],
                ", ".join(user.projects) if user.role in MEMBER_ROLES else "All",
                "Active" if user.status == UserStatus.ACTIVE else "Blocked",
                signed_in.isoformat() if signed_in else "",
                user.created_at.isoformat(),
            ]
        )
    return file.getvalue()


async def _set_projects(
    db: AsyncSession, user_id: UUID, wanted: list[str], changed_by: UUID
) -> None:
    """The caller commits."""
    known = await db.scalars(
        select(JiraProject.project_key).where(JiraProject.project_key.in_(wanted))
    )
    if unknown := set(wanted) - set(known):
        raise NotFoundError(f"There is no project {min(unknown)}")
    members = (
        await db.scalars(select(ProjectMember).where(ProjectMember.user_id == user_id))
    ).all()
    for member in members:
        if member.project_key not in wanted:
            # One by one, so that the audit log names each project
            await db.delete(member)
    db.add_all(
        ProjectMember(project_key=key, user_id=user_id, added_by=changed_by)
        for key in set(wanted) - {member.project_key for member in members}
    )


async def create_user(
    db: AsyncSession, dto: CreateUserRequest, actor: CurrentUser
) -> CreateUserResponse:
    """Someone who was removed gets the old account back, without its keys and projects."""
    user = await db.scalar(select(User).where(User.email == dto.email))
    if user is None:
        user = User(email=dto.email, tenant_id=UUID(actor.tenant_id))
        db.add(user)
    elif user.status != UserStatus.DELETED:
        raise ConflictError("Someone with this email address is already here")

    temp_password = _generate_temp_password()
    user.name = dto.name
    user.role = dto.role
    user.status = UserStatus.ACTIVE
    user.password_hash = hash_password(temp_password)
    user.must_change_password = True
    user.last_signed_in_at = None
    user.jira_api_token_encrypted = None
    user.primary_llm_api_key = None
    user.fallback_llm_api_key = None
    await db.flush()
    await _set_projects(db, user.id, dto.projects, actor.user_id)
    await db.commit()
    await db.refresh(user)
    response = await read_user(db, user)
    return CreateUserResponse(**response.model_dump(), temp_password=temp_password)


async def update_user(
    db: AsyncSession, user: User, dto: UpdateUserRequest, actor: CurrentUser
) -> UserResponse:
    if dto.projects is not None:
        await _set_projects(db, user.id, dto.projects, actor.user_id)
    if dto.name is not None:
        user.name = dto.name
    if dto.role is not None:
        user.role = dto.role
    if dto.status is not None:
        user.status = dto.status
        if dto.status != UserStatus.ACTIVE:
            await end_all_sessions(db, user.id)
    await db.commit()
    await db.refresh(user)
    return await read_user(db, user)


async def soft_delete_user(db: AsyncSession, user: User) -> None:
    """Test cases and the audit log still name the person, so the row stays."""
    user.status = UserStatus.DELETED
    await end_all_sessions(db, user.id)
    await db.execute(delete(ProjectMember).where(ProjectMember.user_id == user.id))
    await db.commit()


async def transition_user_status(
    db: AsyncSession, user: User, *, allowed_from: set[UserStatus], target: UserStatus
) -> UserResponse:
    if user.status not in allowed_from:
        allowed = ", ".join(sorted(allowed_from))
        raise BadRequestError(
            f"Cannot transition user from '{user.status}' to '{target}' (allowed from: {allowed})"
        )
    user.status = target
    if target != UserStatus.ACTIVE:
        await end_all_sessions(db, user.id)
    await db.commit()
    await db.refresh(user)
    return await read_user(db, user)


async def reset_password(db: AsyncSession, user: User) -> str:
    temp_password = _generate_temp_password()
    user.password_hash = hash_password(temp_password)
    user.must_change_password = True
    await end_all_sessions(db, user.id)
    await db.commit()
    return temp_password


async def update_jira_token(db: AsyncSession, user_id: UUID, token: str) -> None:
    user = await db.get(User, user_id)
    if user is None:
        raise NotFoundError("User not found")
    user.jira_api_token_encrypted = encrypt_token(token) if token.strip() else None
    await db.commit()
