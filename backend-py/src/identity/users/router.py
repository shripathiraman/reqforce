from __future__ import annotations

from datetime import UTC, datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Response, status

from src import dependencies
from src.dependencies import Db, Lead
from src.exceptions import BadRequestError, ForbiddenError
from src.identity.users import service
from src.identity.users.dependencies import (
    check_may_give,
    existing_user,
    managed_user,
    other_user,
)
from src.identity.users.models import User, UserStatus
from src.identity.users.schemas import (
    CreateUserRequest,
    CreateUserResponse,
    MessageResponse,
    PaginatedUsersResponse,
    ResetPasswordResponse,
    UpdateJiraTokenRequest,
    UpdateUserRequest,
    UserFilters,
    UserResponse,
)

router = APIRouter(prefix="/users", tags=["users"])


@router.get("")
async def get_users(
    filters: Annotated[UserFilters, Query()], _lead: Lead, db: Db
) -> PaginatedUsersResponse:
    return await service.list_users(db, filters)


@router.get("/export")
async def export_users(_lead: Lead, db: Db) -> Response:
    filename = f"users-{datetime.now(UTC).strftime('%Y-%m-%d')}.csv"
    return Response(
        content=await service.export_users_csv(db),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )


@router.get("/{user_id}")
async def get_user(user: Annotated[User, Depends(existing_user)], db: Db) -> UserResponse:
    return await service.read_user(db, user)


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_new_user(dto: CreateUserRequest, actor: Lead, db: Db) -> CreateUserResponse:
    check_may_give(actor, dto.role)
    return await service.create_user(db, dto, actor)


@router.patch("/{user_id}")
async def patch_user(
    user: Annotated[User, Depends(managed_user)], dto: UpdateUserRequest, actor: Lead, db: Db
) -> UserResponse:
    if dto.role:
        check_may_give(actor, dto.role)
    if user.id == actor.user_id and (
        dto.role not in (None, user.role) or dto.status not in (None, user.status)
    ):
        raise BadRequestError("You cannot change your own role or block yourself")
    return await service.update_user(db, user, dto, actor)


@router.delete("/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_user(user: Annotated[User, Depends(other_user)], db: Db) -> None:
    await service.soft_delete_user(db, user)


@router.patch("/{user_id}/activate")
async def activate_user(user: Annotated[User, Depends(other_user)], db: Db) -> UserResponse:
    return await service.transition_user_status(
        db, user, allowed_from={UserStatus.PENDING}, target=UserStatus.ACTIVE
    )


@router.patch("/{user_id}/deactivate")
async def deactivate_user(user: Annotated[User, Depends(other_user)], db: Db) -> UserResponse:
    return await service.transition_user_status(
        db, user, allowed_from={UserStatus.ACTIVE}, target=UserStatus.INACTIVE
    )


@router.patch("/{user_id}/suspend")
async def suspend_user(user: Annotated[User, Depends(other_user)], db: Db) -> UserResponse:
    return await service.transition_user_status(
        db, user, allowed_from={UserStatus.ACTIVE}, target=UserStatus.SUSPENDED
    )


@router.patch("/{user_id}/reactivate")
async def reactivate_user(user: Annotated[User, Depends(other_user)], db: Db) -> UserResponse:
    return await service.transition_user_status(
        db,
        user,
        allowed_from={UserStatus.INACTIVE, UserStatus.SUSPENDED},
        target=UserStatus.ACTIVE,
    )


@router.post("/{user_id}/reset-password")
async def reset_password(user: Annotated[User, Depends(other_user)], db: Db) -> ResetPasswordResponse:
    return ResetPasswordResponse(temp_password=await service.reset_password(db, user))


@router.patch("/{user_id}/jira-token")
async def set_jira_token(
    user_id: UUID, dto: UpdateJiraTokenRequest, current_user: dependencies.User, db: Db
) -> MessageResponse:
    if current_user.user_id != user_id and current_user.role != "admin":
        raise ForbiddenError("You can only update your own Jira token")
    await service.update_jira_token(db, user_id, dto.token)
    return MessageResponse(message="Jira API token updated successfully")
