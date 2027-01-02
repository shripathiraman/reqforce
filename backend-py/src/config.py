from __future__ import annotations

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Global application configuration loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # Application
    node_env: str = "development"
    port: int = 3000
    cors_origin: str = "http://localhost:5173"
    api_prefix: str = "/api/v1"
    log_level: str = "INFO"
    metrics_enabled: bool = False

    # PostgreSQL
    db_host: str = "localhost"
    db_port: int = 5434
    db_name: str = "reqforge"
    db_user: str = "reqforge"
    db_password: str = "reqforge_pass"
    db_ssl: bool = False
    db_max_connections: int = 10
    db_query_logging: bool = False

    # Multi-tenancy (RLS)
    default_tenant_id: str = "00000000-0000-0000-0000-000000000001"

    # Redis (caching & shared state + Celery broker/backend)
    redis_host: str = "localhost"
    redis_port: int = 6379
    redis_password: str = ""
    redis_cache_db: int = 0
    celery_broker_db: int = 1
    celery_result_db: int = 2

    # JWT
    jwt_secret: str = Field(
        default="abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789"
    )

    # Encryption (AES-256)
    aes_encryption_key: str = ""

    # Langfuse
    langfuse_host: str = "http://localhost:3001"
    langfuse_public_key: str = ""
    langfuse_secret_key: str = ""
    # For the "View Trace" link: the address that a browser can open, and the project there.
    # Without both there is no link.
    langfuse_public_url: str = ""
    langfuse_project_id: str = ""

    # Jira
    jira_base_url: str = ""
    # The public address of this API, which Jira calls for webhooks
    app_base_url: str = "http://localhost:3000"


    # HITL
    hitl_review_expiry_hours: int = 24

    @property
    def database_url(self) -> str:
        """Async SQLAlchemy URL for FastAPI request handling."""
        return (
            f"postgresql+asyncpg://{self.db_user}:{self.db_password}"
            f"@{self.db_host}:{self.db_port}/{self.db_name}"
        )

    @property
    def sync_database_url(self) -> str:
        """Sync SQLAlchemy URL for Alembic migrations and Celery workers."""
        return (
            f"postgresql+psycopg://{self.db_user}:{self.db_password}"
            f"@{self.db_host}:{self.db_port}/{self.db_name}"
        )

    def _redis_url(self, db: int) -> str:
        auth = f":{self.redis_password}@" if self.redis_password else ""
        return f"redis://{auth}{self.redis_host}:{self.redis_port}/{db}"

    @property
    def redis_cache_url(self) -> str:
        return self._redis_url(self.redis_cache_db)

    @property
    def celery_broker_url(self) -> str:
        return self._redis_url(self.celery_broker_db)

    @property
    def celery_result_backend(self) -> str:
        return self._redis_url(self.celery_result_db)

    @property
    def cors_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origin.split(",") if origin.strip()]


settings = Settings()
