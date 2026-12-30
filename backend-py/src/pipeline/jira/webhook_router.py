from __future__ import annotations

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Header, Request, status

from src.dependencies import Admin, Db
from src.pipeline.jira import webhooks
from src.pipeline.jira.schemas import (
    CreateWebhookRequest,
    DeliveryResponse,
    NewWebhookResponse,
    UpdateWebhookRequest,
    WebhookResponse,
)

router = APIRouter(prefix="/jira/webhooks", tags=["jira"])


@router.get("")
async def list_webhooks(_admin: Admin, db: Db) -> list[WebhookResponse]:
    return await webhooks.list_webhooks(db)


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_webhook(dto: CreateWebhookRequest, admin: Admin, db: Db) -> NewWebhookResponse:
    """The only answer that contains the secret."""
    return await webhooks.create_webhook(db, dto, admin)


@router.patch("/{webhook_id}")
async def update_webhook(
    webhook_id: UUID, dto: UpdateWebhookRequest, admin: Admin, db: Db
) -> WebhookResponse:
    return await webhooks.update_webhook(db, webhook_id, dto, admin)


@router.delete("/{webhook_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_webhook(webhook_id: UUID, admin: Admin, db: Db) -> None:
    await webhooks.delete_webhook(db, webhook_id, admin)


@router.post("/receive/{webhook_id}")
async def receive_webhook(
    webhook_id: UUID,
    request: Request,
    db: Db,
    x_hub_signature: Annotated[str | None, Header()] = None,
) -> DeliveryResponse:
    """Public, because Jira cannot sign in. The signature shows that Jira sent the request."""
    # The signature covers the bytes as sent, so FastAPI must not parse the body first
    return await webhooks.receive(db, webhook_id, await request.body(), x_hub_signature)
