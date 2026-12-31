from __future__ import annotations

import asyncio
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager

import socketio
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from prometheus_fastapi_instrumentator import Instrumentator

from src.assistant.chatbot.router import router as chatbot_router
from src.audit.router import router as audit_router
from src.config import settings
from src.exceptions import register_exception_handlers
from src.health.router import router as health_router
from src.identity.auth.router import router as auth_router
from src.identity.profile.router import router as profile_router
from src.identity.tenants.router import router as tenants_router
from src.identity.users.router import router as users_router
from src.langfuse_client import flush_langfuse, initialize_langfuse
from src.logging import configure_logging
from src.pipeline.evaluation.router import router as evaluation_router
from src.pipeline.generator.router import router as generator_router
from src.pipeline.jira.router import jira_router, jira_tickets_router
from src.pipeline.jira.webhook_router import router as jira_webhook_router
from src.pipeline.parser.router import router as parser_router
from src.pipeline.requirement_scoring.router import router as requirement_scoring_router
from src.platform.dashboard.router import router as dashboard_router
from src.platform.notifications.router import router as notifications_router
from src.platform.project_config.router import router as project_config_router
from src.platform.settings.router import router as settings_router
from src.platform.token_usage.router import router as token_usage_router
from src.redis import close_redis_client
from src.socketio_app import sio
from src.workspace.coverage.router import router as coverage_router
from src.workspace.export.router import router as export_router
from src.workspace.hitl.router import router as hitl_router
from src.workspace.quality_rules.router import router as quality_rules_router
from src.workspace.templates.router import router as templates_router
from src.workspace.test_cases.router import router as test_cases_router


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncGenerator[None, None]:
    configure_logging()
    # Verify/seed Langfuse prompts in background so API startup is never blocked
    langfuse_task = asyncio.create_task(initialize_langfuse())
    yield
    if not langfuse_task.done():
        langfuse_task.cancel()
    flush_langfuse()
    await close_redis_client()


def create_app() -> FastAPI:
    app = FastAPI(
        title="Qyntra API",
        description="AI-powered Test Case Generator platform backend migrated from NestJS.",
        version="0.1.0",
        docs_url="/api/docs",
        redoc_url="/api/redoc",
        openapi_url="/api/openapi.json",
        lifespan=lifespan,
    )

    # CORS
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins_list,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type", "Authorization"],
    )

    # Exception handlers matching NestJS JSON error format
    register_exception_handlers(app)

    # Metrics (outside /api/v1 prefix)
    if settings.metrics_enabled:
        Instrumentator().instrument(app).expose(app, endpoint="/metrics", include_in_schema=True)

    # API v1 routers
    app.include_router(health_router, prefix=settings.api_prefix)
    app.include_router(auth_router, prefix=settings.api_prefix)
    app.include_router(users_router, prefix=settings.api_prefix)
    app.include_router(profile_router, prefix=settings.api_prefix)
    app.include_router(tenants_router, prefix=settings.api_prefix)
    app.include_router(audit_router, prefix=settings.api_prefix)
    # Phase 3: Platform
    app.include_router(settings_router, prefix=settings.api_prefix)
    app.include_router(notifications_router, prefix=settings.api_prefix)
    app.include_router(token_usage_router, prefix=settings.api_prefix)
    app.include_router(dashboard_router, prefix=settings.api_prefix)
    app.include_router(project_config_router, prefix=settings.api_prefix)
    # Phase 4: AI Pipeline + consolidated eval-service
    app.include_router(jira_webhook_router, prefix=settings.api_prefix)
    app.include_router(jira_router, prefix=settings.api_prefix)
    app.include_router(jira_tickets_router, prefix=settings.api_prefix)
    app.include_router(parser_router, prefix=settings.api_prefix)
    app.include_router(requirement_scoring_router, prefix=settings.api_prefix)
    app.include_router(generator_router, prefix=settings.api_prefix)
    app.include_router(evaluation_router, prefix=settings.api_prefix)
    # Phase 5: Workspace & Assistant
    app.include_router(test_cases_router, prefix=settings.api_prefix)
    app.include_router(quality_rules_router, prefix=settings.api_prefix)
    app.include_router(templates_router, prefix=settings.api_prefix)
    app.include_router(coverage_router, prefix=settings.api_prefix)
    app.include_router(hitl_router, prefix=settings.api_prefix)
    app.include_router(export_router, prefix=settings.api_prefix)
    app.include_router(chatbot_router, prefix=settings.api_prefix)

    return app


app = create_app()

# Combined ASGI entrypoint exposing both FastAPI and Socket.IO
asgi_app = socketio.ASGIApp(sio, other_asgi_app=app)
