from __future__ import annotations

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field

from src.identity.users.models import UserRole, UserStatus


class CreateUserRequest(BaseModel):
    email: str = Field(min_length=3, max_length=255)
    password: str | None = Field(default=None, min_length=6, max_length=128)
    name: str = Field(min_length=1, max_length=255)
    role: UserRole = UserRole.QA_TESTER


class UpdateUserRequest(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=255)
    role: UserRole | None = None
    status: UserStatus | None = None


class UpdateJiraTokenRequest(BaseModel):
    token: str = Field(min_length=0)


class UserResponse(BaseModel):
    id: UUID
    email: str
    name: str
    role: str
    status: str
    hasJiraToken: bool
    hasPrimaryLlmKey: bool = False
    hasFallbackLlmKey: bool = False
    mustChangePassword: bool
    tenantId: UUID | None = None
    createdAt: datetime
    updatedAt: datetime


class CreateUserResponse(UserResponse):
    tempPassword: str | None = None


class UsersPaginationMeta(BaseModel):
    page: int
    pageSize: int
    limit: int
    total: int
    totalPages: int


class PaginatedUsersResponse(BaseModel):
    data: list[UserResponse]
    pagination: UsersPaginationMeta
    total: int
    page: int
    pageSize: int
    totalPages: int


class ResetPasswordResponse(BaseModel):
    tempPassword: str


class MessageResponse(BaseModel):
    message: str
