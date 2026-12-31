from __future__ import annotations

from datetime import datetime
from typing import Annotated
from uuid import UUID

from pydantic import AfterValidator, BaseModel, Field, StringConstraints

from src.identity.users.models import UserRole, UserStatus
from src.schemas import CamelModel, Pagination, UtcDatetime

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=255)]
Email = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True, to_lower=True, max_length=255, pattern=r"^[^\s@]+@[^\s@]+\.[^\s@]+$"
    ),
]


def _not_deleted(status: UserStatus) -> UserStatus:
    if status == UserStatus.DELETED:
        raise ValueError("Use DELETE to remove a person")
    return status


class CreateUserRequest(CamelModel):
    email: Email
    name: Name
    role: UserRole = UserRole.QA_TESTER
    projects: list[str] = Field(default=[], max_length=1000)


class UpdateUserRequest(CamelModel):
    """What is left out stays as it is."""

    name: Name | None = None
    role: UserRole | None = None
    status: Annotated[UserStatus, AfterValidator(_not_deleted)] | None = None
    projects: list[str] | None = Field(default=None, max_length=1000)


class UserFilters(CamelModel):
    page: int = Field(default=1, ge=1)
    page_size: int = Field(default=20, ge=1, le=100)
    # Part of a name or an email address
    search: str = Field(default="", max_length=255)
    role: UserRole | None = None
    # The key of a project that the person is given
    project: str | None = None
    active: bool | None = None


class UpdateJiraTokenRequest(BaseModel):
    token: str = Field(min_length=0)


class UserResponse(CamelModel):
    id: UUID
    email: str
    name: str
    role: UserRole
    status: UserStatus
    must_change_password: bool
    last_signed_in_at: datetime | None
    created_at: UtcDatetime
    # The keys of the projects that a tester or viewer may see. Others see every project.
    projects: list[str] = []


class CreateUserResponse(UserResponse):
    temp_password: str


class PaginatedUsersResponse(CamelModel):
    data: list[UserResponse]
    pagination: Pagination
    total: int


class ResetPasswordResponse(CamelModel):
    temp_password: str


class MessageResponse(BaseModel):
    message: str
