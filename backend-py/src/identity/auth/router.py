from __future__ import annotations

from fastapi import APIRouter, Depends, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from src.database import get_db
from src.identity.auth.schemas import (
    ChangePasswordRequest,
    ForgotPasswordRequest,
    LoginRequest,
    MessageResponse,
    MustChangePasswordResponse,
    RefreshTokenRequest,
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
    refresh_session_tokens,
    register_user,
)
from src.identity.security import CurrentUser, get_current_user

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=TokenSessionResponse, status_code=status.HTTP_201_CREATED)
async def register(
    dto: RegisterRequest,
    db: AsyncSession = Depends(get_db),
) -> TokenSessionResponse:
    return await register_user(db, email=dto.email, password=dto.password, name=dto.name)


@router.post("/login", response_model=TokenSessionResponse | MustChangePasswordResponse)
async def login(
    dto: LoginRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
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


@router.post("/refresh", response_model=TokenSessionResponse)
async def refresh(
    dto: RefreshTokenRequest,
    db: AsyncSession = Depends(get_db),
) -> TokenSessionResponse:
    return await refresh_session_tokens(db, dto.refreshToken)


@router.post("/forgot-password", response_model=MessageResponse)
async def request_password_reset(
    dto: ForgotPasswordRequest,
    db: AsyncSession = Depends(get_db),
) -> MessageResponse:
    return await forgot_password(db, dto.email)


@router.post("/logout", response_model=MessageResponse)
async def logout(
    current_user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> MessageResponse:
    await logout_user(db, current_user.user_id)
    return MessageResponse(message="Logged out successfully")


@router.get("/me", response_model=UserProfileResponse)
async def get_me(
    current_user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> UserProfileResponse:
    return await get_user_profile(db, current_user.user_id)


@router.post("/change-password", response_model=TokenSessionResponse)
async def change_password(
    dto: ChangePasswordRequest,
    db: AsyncSession = Depends(get_db),
) -> TokenSessionResponse:
    return await complete_forced_password_change(
        db,
        change_password_token=dto.changePasswordToken,
        current_password=dto.currentPassword,
        new_password=dto.newPassword,
    )
