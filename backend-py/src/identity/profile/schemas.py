from __future__ import annotations

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field


class ChangeMyPasswordRequest(BaseModel):
    currentPassword: str = Field(min_length=1)
    newPassword: str = Field(min_length=6, max_length=128)


class UpdateMyJiraTokenRequest(BaseModel):
    token: str | None = None


class UpdateMyLlmKeysRequest(BaseModel):
    primaryLlmApiKey: str | None = None
    fallbackLlmApiKey: str | None = None


class ProfileResponse(BaseModel):
    id: UUID
    email: str
    name: str
    role: str
    status: str
    hasJiraToken: bool
    hasPrimaryLlmKey: bool
    hasFallbackLlmKey: bool
    mustChangePassword: bool
    tenantId: UUID | None = None
    createdAt: datetime
    updatedAt: datetime


class MessageResponse(BaseModel):
    message: str
