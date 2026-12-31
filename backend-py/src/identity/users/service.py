from __future__ import annotations

import csv
import io
import math
import secrets
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.config import settings
from src.exceptions import BadRequestError, ConflictError, NotFoundError
from src.identity.crypto import encrypt_token
from src.identity.security import hash_password
from src.identity.sessions.service import end_all_sessions
from src.identity.users.models import User, UserRole, UserStatus
from src.identity.users.schemas import (
    CreateUserResponse,
    PaginatedUsersResponse,
    UserResponse,
    UsersPaginationMeta,
)


def _to_user_response(user: User) -> UserResponse:
    return UserResponse(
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


def _generate_temp_password() -> str:
    return f"ReqF!{secrets.token_urlsafe(9)}"


async def list_users(
    db: AsyncSession, page: int = 1, page_size: int = 20
) -> PaginatedUsersResponse:
    page = max(page, 1)
    page_size = min(max(page_size, 1), 100)

    total = int(
        (
            await db.execute(
                select(func.count(User.id)).where(User.status != UserStatus.DELETED)
            )
        ).scalar_one()
        or 0
    )
    rows = (
        (
            await db.execute(
                select(User)
                .where(User.status != UserStatus.DELETED)
                .order_by(User.created_at.desc())
                .offset((page - 1) * page_size)
                .limit(page_size)
            )
        )
        .scalars()
        .all()
    )
    total_pages = math.ceil(total / page_size) if total > 0 else 0
    return PaginatedUsersResponse(
        data=[_to_user_response(u) for u in rows],
        pagination=UsersPaginationMeta(
            page=page,
            pageSize=page_size,
            limit=page_size,
            total=total,
            totalPages=total_pages,
        ),
        total=total,
        page=page,
        pageSize=page_size,
        totalPages=total_pages,
    )


async def export_users_csv(db: AsyncSession) -> str:
    rows = (
        (
            await db.execute(
                select(User)
                .where(User.status != UserStatus.DELETED)
                .order_by(User.created_at.desc())
            )
        )
        .scalars()
        .all()
    )
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["Name", "Email", "Role", "Status", "Last Active", "Created On"])
    for u in rows:
        role_val = u.role.value if hasattr(u.role, "value") else str(u.role)
        status_val = u.status.value if hasattr(u.status, "value") else str(u.status)
        writer.writerow(
            [
                u.name,
                u.email,
                role_val,
                status_val,
                u.updated_at.isoformat() if u.updated_at else "",
                u.created_at.isoformat() if u.created_at else "",
            ]
        )
    return buf.getvalue()


async def get_user_by_id(db: AsyncSession, user_id: UUID) -> UserResponse:
    user = await db.get(User, user_id)
    if user is None:
        raise NotFoundError("User not found")
    return _to_user_response(user)


async def create_user(
    db: AsyncSession,
    *,
    email: str,
    name: str,
    role: UserRole = UserRole.QA_TESTER,
    password: str | None = None,
    tenant_id: str | None = None,
) -> CreateUserResponse:
    normalized_email = email.strip().lower()
    existing = (
        await db.execute(select(User).where(User.email == normalized_email))
    ).scalar_one_or_none()
    if existing is not None:
        raise ConflictError("Email already exists")

    temp_password: str | None = None
    if password:
        raw_password = password
        must_change = False
    else:
        temp_password = _generate_temp_password()
        raw_password = temp_password
        must_change = True

    user = User(
        email=normalized_email,
        name=name.strip(),
        password_hash=hash_password(raw_password),
        role=role,
        status=UserStatus.ACTIVE,
        must_change_password=must_change,
        tenant_id=UUID(tenant_id or settings.default_tenant_id),
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)

    base = _to_user_response(user)
    return CreateUserResponse(**base.model_dump(), tempPassword=temp_password)


async def update_user(
    db: AsyncSession,
    user_id: UUID,
    *,
    name: str | None = None,
    role: UserRole | None = None,
    status: UserStatus | None = None,
) -> UserResponse:
    user = await db.get(User, user_id)
    if user is None:
        raise NotFoundError("User not found")
    if name is not None:
        user.name = name.strip()
    if role is not None:
        user.role = role
    if status is not None:
        user.status = status
        if status != UserStatus.ACTIVE:
            await end_all_sessions(db, user_id)
    await db.commit()
    await db.refresh(user)
    return _to_user_response(user)


async def soft_delete_user(db: AsyncSession, user_id: UUID) -> None:
    user = await db.get(User, user_id)
    if user is None:
        raise NotFoundError("User not found")
    user.status = UserStatus.DELETED
    await end_all_sessions(db, user_id)
    await db.commit()


async def transition_user_status(
    db: AsyncSession,
    user_id: UUID,
    *,
    allowed_from: set[UserStatus],
    target: UserStatus,
) -> UserResponse:
    user = await db.get(User, user_id)
    if user is None:
        raise NotFoundError("User not found")
    if user.status not in allowed_from:
        allowed_str = ", ".join(s.value for s in allowed_from)
        raise BadRequestError(
            f"Cannot transition user from '{user.status.value}' to '{target.value}' (allowed from: {allowed_str})"
        )
    user.status = target
    if target != UserStatus.ACTIVE:
        await end_all_sessions(db, user_id)
    await db.commit()
    await db.refresh(user)
    return _to_user_response(user)


async def admin_reset_password(db: AsyncSession, user_id: UUID) -> str:
    user = await db.get(User, user_id)
    if user is None:
        raise NotFoundError("User not found")
    temp_password = _generate_temp_password()
    user.password_hash = hash_password(temp_password)
    user.must_change_password = True
    await end_all_sessions(db, user_id)
    await db.commit()
    return temp_password


async def update_jira_token(db: AsyncSession, user_id: UUID, token: str) -> None:
    user = await db.get(User, user_id)
    if user is None:
        raise NotFoundError("User not found")
    user.jira_api_token_encrypted = encrypt_token(token) if token.strip() else None
    await db.commit()
