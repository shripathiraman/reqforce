from __future__ import annotations

from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager

import socketio
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from prometheus_fastapi_instrumentator import Instrumentator

from src.audit.router import router as audit_router
from src.config import settings
from src.exceptions import register_exception_handlers
from src.health.router import router as health_router
from src.identity.auth.router import router as auth_router
from src.identity.profile.router import router as profile_router
from src.identity.tenants.router import router as tenants_router
from src.identity.users.router import router as users_router
from src.logging import configure_logging
from src.platform.dashboard.router import router as dashboard_router
from src.platform.notifications.router import router as notifications_router
from src.platform.project_config.router import router as project_config_router
from src.platform.settings.router import router as settings_router
from src.platform.token_usage.router import router as token_usage_router
from src.redis import close_redis_client
from src.socketio_app import sio


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncGenerator[None, None]:
    configure_logging()
    yield
    await close_redis_client()


def create_app() -> FastAPI:
    app = FastAPI(
        title="ReqForge API (FastAPI)",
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

    return app


app = create_app()

# Combined ASGI entrypoint exposing both FastAPI and Socket.IO
asgi_app = socketio.ASGIApp(sio, other_asgi_app=app)
