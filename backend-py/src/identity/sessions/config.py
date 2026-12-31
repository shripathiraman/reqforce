from __future__ import annotations

from datetime import timedelta

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class SessionSettings(BaseSettings):
    """How long people stay signed in. The only place that has these limits."""

    model_config = SettingsConfigDict(env_file=".env", env_prefix="SESSION_", extra="ignore")

    idle_minutes: int = Field(default=30, gt=0)
    max_minutes: int = Field(default=8 * 60, gt=0)

    @property
    def idle(self) -> timedelta:
        return timedelta(minutes=self.idle_minutes)

    @property
    def maximum(self) -> timedelta:
        return timedelta(minutes=self.max_minutes)


session_settings = SessionSettings()
