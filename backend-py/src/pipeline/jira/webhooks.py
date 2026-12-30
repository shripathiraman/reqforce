"""Jira tells ReqForce that a ticket changed. Spec: docs/specs/jira-ticket-sync.md.

A delivery only names the ticket. The worker then asks Jira for it, so nothing else in the
request is trusted."""

from __future__ import annotations

import hashlib
import hmac
import secrets
from datetime import UTC, datetime
from uuid import UUID, uuid4

import structlog
from cryptography.exceptions import InvalidTag
from fastapi.concurrency import run_in_threadpool
from kombu.exceptions import OperationalError
from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.audit.models import AuditActionType, AuditEntityType
from src.audit.service import log_audit_event
from src.config import settings
from src.exceptions import NotFoundError, UnauthorizedError
from src.identity.crypto import decrypt_token, encrypt_token
from src.identity.security import CurrentUser
from src.pipeline.jira.models import JiraProject, JiraWebhook
from src.pipeline.jira.schemas import (
    CreateWebhookRequest,
    Delivery,
    DeliveryResponse,
    NewWebhookResponse,
    UpdateWebhookRequest,
    WebhookResponse,
)
from src.pipeline.jira.tasks import sync_changed_ticket
from src.pipeline.queue import QueueUnavailableError

logger = structlog.get_logger(__name__)


def is_signed(secret: str, body: bytes, signature: str | None) -> bool:
    expected = "sha256=" + hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected.encode(), (signature or "").encode())


async def _audit(
    db: AsyncSession,
    user: CurrentUser,
    webhook_id: UUID,
    before: WebhookResponse | None,
    after: WebhookResponse | None,
) -> None:
    """Commits the change too. The snapshots have no secret."""
    await log_audit_event(
        db,
        user_id=user.user_id,
        user_name=user.name,
        user_role=user.role,
        action_type=AuditActionType.CONFIG_CHANGE,
        entity_type=AuditEntityType.CONFIGURATION,
        entity_id=f"jira_webhook:{webhook_id}",
        before_snapshot=before.model_dump(mode="json", by_alias=True) if before else None,
        after_snapshot=after.model_dump(mode="json", by_alias=True) if after else None,
    )


async def _find(db: AsyncSession, webhook_id: UUID) -> JiraWebhook:
    webhook = await db.get(JiraWebhook, webhook_id)
    if webhook is None:
        raise NotFoundError("Webhook not found")
    return webhook


async def _project(db: AsyncSession, key: str) -> JiraProject | None:
    return await db.scalar(select(JiraProject).where(JiraProject.project_key == key))


async def _check_project(db: AsyncSession, key: str | None) -> None:
    if key and await _project(db, key) is None:
        raise NotFoundError(f"{key} is not a monitored project")


async def list_webhooks(db: AsyncSession) -> list[WebhookResponse]:
    rows = await db.scalars(select(JiraWebhook).order_by(JiraWebhook.created_at.desc()))
    return [WebhookResponse.model_validate(row) for row in rows]


async def create_webhook(
    db: AsyncSession, dto: CreateWebhookRequest, user: CurrentUser
) -> NewWebhookResponse:
    await _check_project(db, dto.project_key)
    webhook_id = uuid4()
    secret = secrets.token_urlsafe(32)
    base = f"{settings.app_base_url.rstrip('/')}{settings.api_prefix}"
    webhook = JiraWebhook(
        id=webhook_id,
        name=dto.name,
        callback_url=f"{base}/jira/webhooks/receive/{webhook_id}",
        events=",".join(dto.events),
        secret=encrypt_token(secret),
        project_key=dto.project_key,
        created_by=user.user_id,
    )
    db.add(webhook)
    await db.flush()
    await db.refresh(webhook)
    created = WebhookResponse.model_validate(webhook)
    await _audit(db, user, webhook_id, None, created)
    return NewWebhookResponse(**created.model_dump(), secret=secret)


async def update_webhook(
    db: AsyncSession, webhook_id: UUID, dto: UpdateWebhookRequest, user: CurrentUser
) -> WebhookResponse:
    webhook = await _find(db, webhook_id)
    before = WebhookResponse.model_validate(webhook)
    if dto.name is not None:
        webhook.name = dto.name
    if dto.events is not None:
        webhook.events = ",".join(dto.events)
    if dto.active is not None:
        webhook.active = dto.active
    if "project_key" in dto.model_fields_set:
        await _check_project(db, dto.project_key)
        webhook.project_key = dto.project_key
    await db.flush()
    await db.refresh(webhook)
    after = WebhookResponse.model_validate(webhook)
    await _audit(db, user, webhook_id, before, after)
    return after


async def delete_webhook(db: AsyncSession, webhook_id: UUID, user: CurrentUser) -> None:
    webhook = await _find(db, webhook_id)
    before = WebhookResponse.model_validate(webhook)
    await db.delete(webhook)
    await _audit(db, user, webhook_id, before, None)


def _secret(webhook: JiraWebhook) -> str | None:
    try:
        return decrypt_token(webhook.secret)
    except (ValueError, InvalidTag):
        # The legacy backend saved secrets as plain text, and the encryption key can change
        logger.warning("jira_webhook_secret_unreadable", webhook_id=str(webhook.id))
        return None


async def _named_ticket(
    db: AsyncSession, webhook: JiraWebhook, body: bytes
) -> tuple[UUID, str] | str:
    """The project and the key of the ticket to download, or why there is none."""
    if not webhook.active:
        return "This webhook is off"
    try:
        delivery = Delivery.model_validate_json(body)
    except ValidationError:
        return "The request names no ticket"
    if delivery.webhook_event not in webhook.events.split(","):
        return "This webhook does not listen to this event"
    key = delivery.issue.key
    project_key = key.rpartition("-")[0]
    project = await _project(db, project_key)
    if project is None or webhook.project_key not in (None, project_key):
        return "This webhook does not listen to this project"
    return project.id, key


async def receive(
    db: AsyncSession, webhook_id: UUID, body: bytes, signature: str | None
) -> DeliveryResponse:
    """Check who sent it, and leave the download to the worker, because Jira waits for the answer."""
    webhook = await _find(db, webhook_id)
    secret = _secret(webhook)
    if secret is None or not is_signed(secret, body, signature):
        raise UnauthorizedError("The signature is missing or wrong")
    webhook.trigger_count = JiraWebhook.trigger_count + 1
    webhook.last_triggered_at = datetime.now(UTC)
    named = await _named_ticket(db, webhook, body)
    await db.commit()
    if isinstance(named, str):
        return DeliveryResponse(accepted=False, message=named)
    project_id, key = named
    try:
        await run_in_threadpool(sync_changed_ticket.delay, str(project_id), key)
    except OperationalError as error:
        # Jira sends it again after a 503
        raise QueueUnavailableError from error
    return DeliveryResponse(accepted=True, message=f"{key} will be downloaded")
