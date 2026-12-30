"""Base classes for request and response schemas."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Annotated

from pydantic import AfterValidator, BaseModel, ConfigDict
from pydantic.alias_generators import to_camel


def _as_utc(value: datetime) -> datetime:
    return value.replace(tzinfo=UTC) if value.tzinfo is None else value


# Most tables store UTC without a zone. A browser reads that as local time, so add the zone.
UtcDatetime = Annotated[datetime, AfterValidator(_as_utc)]


class CamelModel(BaseModel):
    """camelCase in JSON, snake_case in Python. Reads ORM objects."""

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, from_attributes=True)


class Pagination(CamelModel):
    page: int
    page_size: int
    total: int
    total_pages: int


def paginate(page: int, page_size: int, total: int) -> Pagination:
    return Pagination(
        page=page, page_size=page_size, total=total, total_pages=-(-total // page_size)
    )
