from __future__ import annotations

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field


class RegisterRequest(BaseModel):
    email: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=6, max_length=128)
    name: str = Field(min_length=1, max_length=255)


class LoginRequest(BaseModel):
    email: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=1, max_length=128)


class RefreshTokenRequest(BaseModel):
    refreshToken: str = Field(min_length=1)


class ForgotPasswordRequest(BaseModel):
    email: str = Field(min_length=3, max_length=255)


class ChangePasswordRequest(BaseModel):
    changePasswordToken: str = Field(min_length=1)
    currentPassword: str = Field(min_length=1)
    newPassword: str = Field(min_length=6, max_length=128)


class AuthUserSummary(BaseModel):
    id: UUID
    email: str
    name: str
    role: str


class TokenSessionResponse(BaseModel):
    accessToken: str
    refreshToken: str
    expiresIn: int
    user: AuthUserSummary


class MustChangePasswordResponse(BaseModel):
    mustChangePassword: bool = True
    changePasswordToken: str
    userId: UUID
    email: str


class MessageResponse(BaseModel):
    message: str


class UserProfileResponse(BaseModel):
    id: UUID
    email: str
    name: str
    role: str
    status: str
    hasJiraToken: bool
    mustChangePassword: bool
    tenantId: UUID | None = None
    createdAt: datetime
    updatedAt: datetime
