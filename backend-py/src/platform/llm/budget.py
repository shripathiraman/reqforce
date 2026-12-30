from __future__ import annotations

from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.identity.users.models import User, UserRole, UserStatus
from src.platform.llm.client import Route
from src.platform.llm.errors import LlmBudgetExceededError
from src.platform.notifications.models import Notification, NotificationType
from src.platform.settings.schemas import BudgetSettings
from src.platform.settings.service import get_budget_settings
from src.platform.token_usage.models import TokenUsage

# Euros per user and day
DAILY_LIMITS = {"admin": 5.0, "qa_lead": 2.0, "qa_tester": 1.0}


async def _spent(db: AsyncSession, since: datetime, user_id: UUID | None = None) -> float:
    query = select(func.coalesce(func.sum(TokenUsage.cost_euro), 0)).where(
        TokenUsage.created_at >= since
    )
    if user_id is not None:
        query = query.where(TokenUsage.user_id == user_id)
    return float((await db.execute(query)).scalar_one())


def _today() -> datetime:
    return datetime.now(UTC).replace(tzinfo=None, hour=0, minute=0, second=0, microsecond=0)


async def allowed_routes(
    db: AsyncSession, routes: list[Route], user_id: UUID, role: str, estimate: float
) -> list[Route]:
    """The routes that the budget leaves open. Raises if there is none."""
    daily_limit = DAILY_LIMITS.get(role, 0)
    if await _spent(db, _today(), user_id) + estimate > daily_limit:
        raise LlmBudgetExceededError(
            f"You have reached your daily limit of €{daily_limit:.2f} for AI calls."
        )

    budget = BudgetSettings.model_validate(await get_budget_settings(db))
    if await _spent(db, _today().replace(day=1)) + estimate <= budget.monthly_budget_eur:
        return routes
    if budget.exhaustion_behavior == "fallback_to_groq":
        groq = [route for route in routes if route.provider == "groq"]
        if groq:
            return groq
    raise LlmBudgetExceededError(
        "The monthly AI budget is used up. An admin can raise it under Admin > Budget."
    )


async def spent_today(db: AsyncSession, user_id: UUID, role: str) -> tuple[float, float]:
    """What the person's AI calls cost today, and the daily limit. In euros."""
    return await _spent(db, _today(), user_id), DAILY_LIMITS.get(role, 0)


async def alert_admins(db: AsyncSession, cost: float) -> None:
    """Call it after `cost` was recorded. Only the call that passes the threshold alerts."""
    budget = BudgetSettings.model_validate(await get_budget_settings(db))
    threshold = budget.monthly_budget_eur * budget.alert_threshold_percent / 100
    spent = await _spent(db, _today().replace(day=1))
    if not spent - cost < threshold <= spent:
        return
    admins = await db.scalars(
        select(User.id).where(User.role == UserRole.ADMIN, User.status == UserStatus.ACTIVE)
    )
    db.add_all(
        Notification(
            user_id=admin,
            type=NotificationType.BUDGET_ALERT,
            title="AI budget alert",
            message=(
                f"{budget.alert_threshold_percent}% of the monthly AI budget is used:"
                f" €{spent:.2f} of €{budget.monthly_budget_eur:.2f}."
            ),
        )
        for admin in admins
    )
