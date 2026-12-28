from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from src.database import get_db
from src.identity.profile.schemas import (
    ChangeMyPasswordRequest,
    MessageResponse,
    ProfileResponse,
    UpdateMyJiraTokenRequest,
    UpdateMyLlmKeysRequest,
)
from src.identity.profile.service import (
    change_my_password,
    get_my_profile,
    update_my_jira_token,
    update_my_llm_keys,
)
from src.identity.security import CurrentUser, get_current_user

router = APIRouter(prefix="/profile", tags=["profile"])


@router.get("/me", response_model=ProfileResponse)
async def read_my_profile(
    current_user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ProfileResponse:
    return await get_my_profile(db, current_user.user_id)


@router.patch("/me/password", response_model=MessageResponse)
async def patch_my_password(
    dto: ChangeMyPasswordRequest,
    current_user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> MessageResponse:
    await change_my_password(
        db,
        current_user.user_id,
        current_password=dto.currentPassword,
        new_password=dto.newPassword,
    )
    return MessageResponse(message="Password updated successfully")


@router.post("/me/jira-token", response_model=MessageResponse)
async def post_my_jira_token(
    dto: UpdateMyJiraTokenRequest,
    current_user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> MessageResponse:
    await update_my_jira_token(db, current_user.user_id, token=dto.token)
    return MessageResponse(message="Jira token settings updated successfully")


@router.post("/me/llm-keys", response_model=MessageResponse)
async def post_my_llm_keys(
    dto: UpdateMyLlmKeysRequest,
    current_user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> MessageResponse:
    await update_my_llm_keys(
        db,
        current_user.user_id,
        primary_llm_api_key=dto.primaryLlmApiKey,
        fallback_llm_api_key=dto.fallbackLlmApiKey,
    )
    return MessageResponse(message="Personal LLM key settings updated successfully")
