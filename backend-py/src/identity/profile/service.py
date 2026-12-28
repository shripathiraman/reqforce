from __future__ import annotations

from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from src.exceptions import BadRequestError, NotFoundError
from src.identity.crypto import encrypt_token
from src.identity.profile.schemas import ProfileResponse
from src.identity.security import hash_password, verify_password
from src.identity.users.models import User


async def get_my_profile(db: AsyncSession, user_id: UUID) -> ProfileResponse:
    user = await db.get(User, user_id)
    if user is None:
        raise NotFoundError("User not found")
    return ProfileResponse(
        id=user.id,
        email=user.email,
        name=user.name,
        role=user.role.value if hasattr(user.role, "value") else str(user.role),
        status=user.status.value if hasattr(user.status, "value") else str(user.status),
        hasJiraToken=bool(user.jira_api_token_encrypted),
        hasPrimaryLlmKey=bool(user.primary_llm_api_key),
        hasFallbackLlmKey=bool(user.fallback_llm_api_key),
        mustChangePassword=bool(user.must_change_password),
        tenantId=user.tenant_id,
        createdAt=user.created_at,
        updatedAt=user.updated_at,
    )


async def change_my_password(
    db: AsyncSession, user_id: UUID, *, current_password: str, new_password: str
) -> None:
    user = await db.get(User, user_id)
    if user is None:
        raise NotFoundError("User not found")
    if not verify_password(current_password, user.password_hash):
        raise BadRequestError("Current password is incorrect")
    if current_password == new_password:
        raise BadRequestError("New password must be different from current password")
    user.password_hash = hash_password(new_password)
    user.must_change_password = False
    await db.commit()


async def update_my_jira_token(
    db: AsyncSession, user_id: UUID, *, token: str | None
) -> None:
    if token is None:
        return
    user = await db.get(User, user_id)
    if user is None:
        raise NotFoundError("User not found")
    user.jira_api_token_encrypted = encrypt_token(token) if token.strip() else None
    await db.commit()


async def update_my_llm_keys(
    db: AsyncSession,
    user_id: UUID,
    *,
    primary_llm_api_key: str | None,
    fallback_llm_api_key: str | None,
) -> None:
    user = await db.get(User, user_id)
    if user is None:
        raise NotFoundError("User not found")
    if primary_llm_api_key is not None:
        user.primary_llm_api_key = (
            encrypt_token(primary_llm_api_key) if primary_llm_api_key.strip() else None
        )
    if fallback_llm_api_key is not None:
        user.fallback_llm_api_key = (
            encrypt_token(fallback_llm_api_key) if fallback_llm_api_key.strip() else None
        )
    await db.commit()
