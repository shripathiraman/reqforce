from __future__ import annotations

from fastapi import status

from src.exceptions import AppException


class LlmError(AppException):
    """An LLM call that gave no usable answer. The message can be shown to a user."""


class LlmNotConfiguredError(LlmError):
    def __init__(self) -> None:
        super().__init__(
            status.HTTP_409_CONFLICT,
            "No AI key is configured. An admin can add one under Admin > LLM Orchestration.",
            "Conflict",
        )


class LlmBudgetExceededError(LlmError):
    def __init__(self, message: str) -> None:
        super().__init__(status.HTTP_429_TOO_MANY_REQUESTS, message, "Too Many Requests")


class LlmUnavailableError(LlmError):
    def __init__(
        self, reasons: list[str], *, answered: bool = False, rate_limited: bool = False
    ) -> None:
        """`answered`: every provider answered, but never in the expected format.
        `rate_limited`: a provider refused only because of its limit, so a later call can work."""
        self.answered = answered
        self.rate_limited = rate_limited
        super().__init__(
            status.HTTP_502_BAD_GATEWAY,
            f"The AI call failed. {'. '.join(reasons)}.",
            "Bad Gateway",
        )
