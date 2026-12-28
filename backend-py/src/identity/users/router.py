from __future__ import annotations

from datetime import UTC, datetime
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from src.database import get_db
from src.exceptions import ForbiddenError
from src.identity.security import CurrentUser, get_current_user, require_roles
from src.identity.users.models import UserStatus
from src.identity.users.schemas import (
    CreateUserRequest,
    CreateUserResponse,
    MessageResponse,
    PaginatedUsersResponse,
    ResetPasswordResponse,
    UpdateJiraTokenRequest,
    UpdateUserRequest,
    UserResponse,
)
from src.identity.users.service import (
    admin_reset_password,
    create_user,
    export_users_csv,
    get_user_by_id,
    list_users,
    soft_delete_user,
    transition_user_status,
    update_jira_token,
    update_user,
)

router = APIRouter(prefix="/users", tags=["users"])


@router.get("", response_model=PaginatedUsersResponse)
async def get_users(
    page: int = Query(default=1, ge=1),
    pageSize: int = Query(default=20, ge=1, le=100),
    _admin: CurrentUser = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
) -> PaginatedUsersResponse:
    return await list_users(db, page=page, page_size=pageSize)


@router.get("/export")
async def export_users(
    _admin: CurrentUser = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
) -> Response:
    csv_data = await export_users_csv(db)
    filename = f"users-{datetime.now(UTC).strftime('%Y-%m-%d')}.csv"
    return Response(
        content=csv_data,
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )


@router.get("/{user_id}", response_model=UserResponse)
async def get_user(
    user_id: UUID,
    _admin: CurrentUser = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
) -> UserResponse:
    return await get_user_by_id(db, user_id)


@router.post("", response_model=CreateUserResponse, status_code=status.HTTP_201_CREATED)
async def create_new_user(
    dto: CreateUserRequest,
    admin: CurrentUser = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
) -> CreateUserResponse:
    return await create_user(
        db,
        email=dto.email,
        name=dto.name,
        role=dto.role,
        password=dto.password,
        tenant_id=admin.tenant_id,
    )


@router.patch("/{user_id}", response_model=UserResponse)
async def patch_user(
    user_id: UUID,
    dto: UpdateUserRequest,
    _admin: CurrentUser = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
) -> UserResponse:
    return await update_user(db, user_id, name=dto.name, role=dto.role, status=dto.status)


@router.delete("/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_user(
    user_id: UUID,
    _admin: CurrentUser = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
) -> Response:
    await soft_delete_user(db, user_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.patch("/{user_id}/activate", response_model=UserResponse)
async def activate_user(
    user_id: UUID,
    _admin: CurrentUser = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
) -> UserResponse:
    return await transition_user_status(
        db, user_id, allowed_from={UserStatus.PENDING}, target=UserStatus.ACTIVE
    )


@router.patch("/{user_id}/deactivate", response_model=UserResponse)
async def deactivate_user(
    user_id: UUID,
    _admin: CurrentUser = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
) -> UserResponse:
    return await transition_user_status(
        db, user_id, allowed_from={UserStatus.ACTIVE}, target=UserStatus.INACTIVE
    )


@router.patch("/{user_id}/suspend", response_model=UserResponse)
async def suspend_user(
    user_id: UUID,
    _admin: CurrentUser = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
) -> UserResponse:
    return await transition_user_status(
        db, user_id, allowed_from={UserStatus.ACTIVE}, target=UserStatus.SUSPENDED
    )


@router.patch("/{user_id}/reactivate", response_model=UserResponse)
async def reactivate_user(
    user_id: UUID,
    _admin: CurrentUser = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
) -> UserResponse:
    return await transition_user_status(
        db,
        user_id,
        allowed_from={UserStatus.INACTIVE, UserStatus.SUSPENDED},
        target=UserStatus.ACTIVE,
    )


@router.post("/{user_id}/reset-password", response_model=ResetPasswordResponse)
async def reset_password(
    user_id: UUID,
    _admin: CurrentUser = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
) -> ResetPasswordResponse:
    temp_password = await admin_reset_password(db, user_id)
    return ResetPasswordResponse(tempPassword=temp_password)


@router.patch("/{user_id}/jira-token", response_model=MessageResponse)
async def set_jira_token(
    user_id: UUID,
    dto: UpdateJiraTokenRequest,
    current_user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> MessageResponse:
    if current_user.sub != str(user_id) and current_user.role != "admin":
        raise ForbiddenError("You can only update your own Jira token")
    await update_jira_token(db, user_id, dto.token)
    return MessageResponse(message="Jira API token updated successfully")
