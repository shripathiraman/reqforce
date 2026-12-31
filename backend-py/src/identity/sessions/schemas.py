from __future__ import annotations

from pydantic import BaseModel


class SessionLimits(BaseModel):
    """Seconds and not times, because the clock of the browser can be wrong."""

    idleSecondsLeft: int
    secondsLeft: int
