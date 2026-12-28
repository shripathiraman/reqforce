from __future__ import annotations

from uuid import UUID

import structlog
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.audit.models import AuditActionType, AuditEntityType
from src.audit.service import log_audit_event
from src.config import settings
from src.exceptions import (
    BadRequestError,
    ConflictError,
    NotFoundError,
    UnauthorizedError,
)
from src.identity.auth.schemas import (
    AuthUserSummary,
    MessageResponse,
    MustChangePasswordResponse,
    TokenSessionResponse,
    UserProfileResponse,
)
from src.identity.security import (
    create_jwt_token,
    decode_jwt_token,
    hash_password,
    verify_password,
)
from src.identity.users.models import User, UserRole, UserStatus

logger = structlog.get_logger(__name__)


def _issue_tokens(user: User) -> tuple[str, str, int]:
    role_val = user.role.value if hasattr(user.role, "value") else str(user.role)
    payload = {
        "sub": str(user.id),
        "email": user.email,
        "name": user.name,
        "role": role_val,
        "tenantId": str(user.tenant_id) if user.tenant_id else settings.default_tenant_id,
    }
    access_token = create_jwt_token(payload, settings.jwt_access_expiry)
    refresh_token = create_jwt_token(payload, settings.jwt_refresh_expiry)
    return access_token, refresh_token, settings.jwt_access_expiry


def _to_session_response(
    user: User, access_token: str, refresh_token: str, expires_in: int
) -> TokenSessionResponse:
    role_val = user.role.value if hasattr(user.role, "value") else str(user.role)
    return TokenSessionResponse(
        accessToken=access_token,
        refreshToken=refresh_token,
        expiresIn=expires_in,
        user=AuthUserSummary(id=user.id, email=user.email, name=user.name, role=role_val),
    )


async def _find_user_by_email(db: AsyncSession, email: str) -> User | None:
    stmt = select(User).where(User.email == email.strip().lower())
    return (await db.execute(stmt)).scalar_one_or_none()


async def register_user(
    db: AsyncSession, *, email: str, password: str, name: str
) -> TokenSessionResponse:
    normalized_email = email.strip().lower()
    existing = await _find_user_by_email(db, normalized_email)
    if existing is not None:
        raise ConflictError("Email already exists")

    user = User(
        email=normalized_email,
        password_hash=hash_password(password),
        name=name.strip(),
        role=UserRole.QA_TESTER,
        status=UserStatus.ACTIVE,
        must_change_password=False,
        tenant_id=UUID(settings.default_tenant_id),
    )
    db.add(user)
    await db.flush()

    access_token, refresh_token, expires_in = _issue_tokens(user)
    user.refresh_token = refresh_token
    await db.commit()
    await db.refresh(user)

    logger.info("user_registered", email=user.email)
    return _to_session_response(user, access_token, refresh_token, expires_in)


async def login_user(
    db: AsyncSession,
    *,
    email: str,
    password: str,
    ip_address: str | None = None,
    user_agent: str | None = None,
) -> TokenSessionResponse | MustChangePasswordResponse:
    user = await _find_user_by_email(db, email)
    if user is None:
        raise UnauthorizedError("Invalid email or password")

    if user.status != UserStatus.ACTIVE:
        if user.status == UserStatus.PENDING:
            raise UnauthorizedError("Account is pending approval")
        if user.status == UserStatus.SUSPENDED:
            raise UnauthorizedError("Account has been suspended")
        raise UnauthorizedError("Account is deactivated")

    if not verify_password(password, user.password_hash):
        try:
            await log_audit_event(
                db,
                user_id=user.id,
                user_name=user.name,
                user_role=user.role.value,
                action_type=AuditActionType.LOGIN,
                entity_type=AuditEntityType.USER,
                entity_id=str(user.id),
                after_snapshot={
                    "email": user.email,
                    "outcome": "failed",
                    "reason": "Invalid email or password",
                },
                ip_address=ip_address,
                user_agent=user_agent,
            )
        except Exception as exc:  # pragma: no cover
            logger.error("login_audit_failed", user_id=str(user.id), error=str(exc))
        raise UnauthorizedError("Invalid email or password")

    if user.must_change_password:
        change_token = create_jwt_token(
            {"sub": str(user.id), "purpose": "change-password"},
            expires_in_seconds=600,
        )
        return MustChangePasswordResponse(
            mustChangePassword=True,
            changePasswordToken=change_token,
            userId=user.id,
            email=user.email,
        )

    access_token, refresh_token, expires_in = _issue_tokens(user)
    user.refresh_token = refresh_token
    await db.commit()
    await db.refresh(user)

    try:
        await log_audit_event(
            db,
            user_id=user.id,
            user_name=user.name,
            user_role=user.role.value,
            action_type=AuditActionType.LOGIN,
            entity_type=AuditEntityType.USER,
            entity_id=str(user.id),
            after_snapshot={"email": user.email, "outcome": "success"},
            ip_address=ip_address,
            user_agent=user_agent,
        )
    except Exception as exc:  # pragma: no cover
        logger.error("login_audit_failed", user_id=str(user.id), error=str(exc))

    logger.info("user_logged_in", email=user.email)
    return _to_session_response(user, access_token, refresh_token, expires_in)


async def refresh_session_tokens(
    db: AsyncSession, refresh_token: str
) -> TokenSessionResponse:
    payload = decode_jwt_token(refresh_token)
    email = payload.get("email")
    if not email:
        raise UnauthorizedError("Invalid refresh token")

    user = await _find_user_by_email(db, email)
    if user is None or user.status != UserStatus.ACTIVE:
        raise UnauthorizedError("Invalid refresh token")

    if user.refresh_token != refresh_token:
        # Possible token reuse detected — revoke active session
        user.refresh_token = None
        await db.commit()
        logger.warning("refresh_token_reuse_detected", user_id=str(user.id))
        raise UnauthorizedError("Refresh token has been revoked")

    new_access, new_refresh, expires_in = _issue_tokens(user)
    user.refresh_token = new_refresh
    await db.commit()
    await db.refresh(user)

    return _to_session_response(user, new_access, new_refresh, expires_in)


async def forgot_password(db: AsyncSession, email: str) -> MessageResponse:
    user = await _find_user_by_email(db, email)
    if user is not None:
        logger.info("password_reset_requested", email=email)
    else:
        logger.info("password_reset_requested_unknown", email=email)
    return MessageResponse(
        message="If an account with that email exists, a password reset link has been sent."
    )


async def logout_user(db: AsyncSession, user_id: UUID) -> None:
    user = await db.get(User, user_id)
    if user is not None:
        user.refresh_token = None
        await db.commit()
    logger.info("user_logged_out", user_id=str(user_id))


async def get_user_profile(db: AsyncSession, user_id: UUID) -> UserProfileResponse:
    user = await db.get(User, user_id)
    if user is None:
        raise NotFoundError("User not found")
    return UserProfileResponse(
        id=user.id,
        email=user.email,
        name=user.name,
        role=user.role.value if hasattr(user.role, "value") else str(user.role),
        status=user.status.value if hasattr(user.status, "value") else str(user.status),
        hasJiraToken=bool(user.jira_api_token_encrypted),
        mustChangePassword=bool(user.must_change_password),
        tenantId=user.tenant_id,
        createdAt=user.created_at,
        updatedAt=user.updated_at,
    )


async def complete_forced_password_change(
    db: AsyncSession,
    *,
    change_password_token: str,
    current_password: str,
    new_password: str,
) -> TokenSessionResponse:
    payload = decode_jwt_token(change_password_token)
    if payload.get("purpose") != "change-password" or not payload.get("sub"):
        raise UnauthorizedError("Invalid or expired change-password token")

    user = await db.get(User, UUID(str(payload["sub"])))
    if user is None:
        raise UnauthorizedError("Invalid request")

    if not verify_password(current_password, user.password_hash):
        raise BadRequestError("Current password is incorrect")

    if current_password == new_password:
        raise BadRequestError("New password must be different from the current password")

    user.password_hash = hash_password(new_password)
    user.must_change_password = False

    access_token, refresh_token, expires_in = _issue_tokens(user)
    user.refresh_token = refresh_token
    await db.commit()
    await db.refresh(user)

    logger.info("password_changed", user_id=str(user.id))
    return _to_session_response(user, access_token, refresh_token, expires_in)
