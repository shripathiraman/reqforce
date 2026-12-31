from __future__ import annotations

from fastapi import APIRouter, Request, status

from src.dependencies import Db, User
from src.identity.auth.schemas import (
    ChangePasswordRequest,
    ForgotPasswordRequest,
    LoginRequest,
    MessageResponse,
    MustChangePasswordResponse,
    RegisterRequest,
    TokenSessionResponse,
    UserProfileResponse,
)
from src.identity.auth.service import (
    complete_forced_password_change,
    forgot_password,
    get_user_profile,
    login_user,
    logout_user,
    register_user,
)
from src.identity.sessions.schemas import SessionLimits
from src.identity.sessions.service import record_activity

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=TokenSessionResponse, status_code=status.HTTP_201_CREATED)
async def register(
    dto: RegisterRequest,
    db: Db,
) -> TokenSessionResponse:
    return await register_user(db, email=dto.email, password=dto.password, name=dto.name)


@router.post("/login", response_model=TokenSessionResponse | MustChangePasswordResponse)
async def login(
    dto: LoginRequest,
    request: Request,
    db: Db,
) -> TokenSessionResponse | MustChangePasswordResponse:
    ip_address = request.client.host if request.client else None
    user_agent = request.headers.get("user-agent")
    return await login_user(
        db,
        email=dto.email,
        password=dto.password,
        ip_address=ip_address,
        user_agent=user_agent,
    )


@router.post("/session/activity")
async def report_activity(current_user: User, db: Db) -> SessionLimits:
    """The person did something. No other request extends a session, because pages poll."""
    return await record_activity(db, current_user.session)


@router.post("/forgot-password", response_model=MessageResponse)
async def request_password_reset(
    dto: ForgotPasswordRequest,
    db: Db,
) -> MessageResponse:
    return await forgot_password(db, dto.email)


@router.post("/logout", response_model=MessageResponse)
async def logout(
    current_user: User,
    db: Db,
) -> MessageResponse:
    await logout_user(db, current_user.session)
    return MessageResponse(message="Logged out successfully")


@router.get("/me", response_model=UserProfileResponse)
async def get_me(
    current_user: User,
    db: Db,
) -> UserProfileResponse:
    return await get_user_profile(db, current_user.user_id)


@router.post("/change-password", response_model=TokenSessionResponse)
async def change_password(
    dto: ChangePasswordRequest,
    db: Db,
) -> TokenSessionResponse:
    return await complete_forced_password_change(
        db,
        change_password_token=dto.changePasswordToken,
        current_password=dto.currentPassword,
        new_password=dto.newPassword,
    )
