from __future__ import annotations

from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from httpx import AsyncClient
from sqlalchemy import create_engine
from src import models  # noqa: F401
from src.audit.models import AuditActionType, AuditEntityType
from src.config import settings
from src.database import Base
from tests.conftest import Alembic, connect

ADD_USER = "INSERT INTO users (email, password_hash, name) VALUES ('ada@example.com', 'x', 'Ada')"


async def test_a_user_can_register_on_a_new_database(migrated_client: AsyncClient) -> None:
    response = await migrated_client.post(
        "/api/v1/auth/register",
        json={"name": "Ada", "email": "ada@example.com", "password": "Correct-horse-1"},
    )

    assert response.status_code == 201, response.text


def test_a_new_database_matches_the_models(empty_database: str, alembic: Alembic) -> None:
    assert alembic("upgrade", "head").returncode == 0

    engine = create_engine(settings.sync_database_url.rsplit("/", 1)[0] + f"/{empty_database}")
    with engine.connect() as connection:
        context = MigrationContext.configure(connection)
        differences = compare_metadata(context, Base.metadata)
    engine.dispose()

    # The models do not declare these yet, so Alembic wants to remove them. See
    # "Known traps" in docs/architecture.md.
    undeclared = {"remove_index", "remove_constraint"}
    assert [d for d in differences if d[0] not in undeclared] == []


def test_a_database_that_nestjs_created_keeps_its_data(
    empty_database: str, alembic: Alembic
) -> None:
    alembic("upgrade", "head")
    with connect(empty_database) as database:
        database.execute(ADD_USER)
        database.execute("DROP TABLE alembic_version")

    result = alembic("upgrade", "head")

    assert result.returncode == 0, result.stderr
    with connect(empty_database) as database:
        assert database.execute("SELECT email FROM users").fetchall() == [("ada@example.com",)]


def test_an_early_nestjs_audit_table_can_record_every_change(
    empty_database: str, alembic: Alembic
) -> None:
    alembic("upgrade", "0006_chat_message_provenance")
    with connect(empty_database) as database:
        # As NestJS created it before 2026-05-14
        database.execute("ALTER TYPE audit_logs_action_type_enum RENAME VALUE 'delete' TO 'old_a'")
        database.execute(
            "ALTER TYPE audit_logs_entity_type_enum RENAME VALUE 'configuration' TO 'old_e'"
        )
        database.execute(
            "ALTER TABLE audit_logs ALTER COLUMN entity_id TYPE uuid USING entity_id::uuid"
        )

    result = alembic("upgrade", "head")

    assert result.returncode == 0, result.stderr
    with connect(empty_database) as database:
        for action in AuditActionType:
            for entity in AuditEntityType:
                database.execute(
                    "INSERT INTO audit_logs (user_id, user_name, user_role, action_type,"
                    " entity_type, entity_id) VALUES (gen_random_uuid(), 'A', 'admin', %s, %s,"
                    " 'Budget')",
                    (action.value, entity.value),
                )


def test_a_partly_created_database_is_refused(empty_database: str, alembic: Alembic) -> None:
    alembic("upgrade", "head")
    with connect(empty_database) as database:
        database.execute("DROP TABLE alembic_version, chat_messages")

    result = alembic("upgrade", "head")

    assert result.returncode != 0
    assert "missing: chat_messages" in result.stderr


def test_downgrade_removes_the_empty_schema(empty_database: str, alembic: Alembic) -> None:
    alembic("upgrade", "head")

    assert alembic("downgrade", "0001_baseline").returncode == 0

    with connect(empty_database) as database:
        tables = database.execute("SELECT tablename FROM pg_tables WHERE schemaname = 'public'")
        assert tables.fetchall() == [("alembic_version",)]
    assert alembic("upgrade", "head").returncode == 0


def test_downgrade_refuses_to_delete_data(empty_database: str, alembic: Alembic) -> None:
    alembic("upgrade", "head")
    with connect(empty_database) as database:
        database.execute(ADD_USER)

    result = alembic("downgrade", "0001_baseline")

    assert result.returncode != 0
    assert "not empty: users" in result.stderr
    with connect(empty_database) as database:
        assert database.execute("SELECT email FROM users").fetchall() == [("ada@example.com",)]


async def test_a_new_database_has_the_built_in_templates(migrated_client: AsyncClient) -> None:
    session = await migrated_client.post(
        "/api/v1/auth/register",
        json={"name": "Ada", "email": "ada@example.com", "password": "Correct-horse-1"},
    )
    headers = {"Authorization": f"Bearer {session.json()['accessToken']}"}

    response = await migrated_client.get("/api/v1/templates/builtin", headers=headers)

    templates = {t["name"]: t for t in response.json()}
    assert {name: (t["industry"], t["tier"], len(t["rules"])) for name, t in templates.items()} == {
        "Generic Base": ("generic", "standard", 7),
        "Financial Services": ("financial_services", "premium", 4),
        "Healthcare / HIPAA": ("healthcare", "premium", 4),
        "Gaming": ("gaming", "standard", 4),
        "E-commerce": ("ecommerce", "standard", 4),
    }
    base_id = templates.pop("Generic Base")["id"]
    assert {t["parentTemplateId"] for t in templates.values()} == {base_id}


def test_built_in_templates_from_nestjs_are_kept(empty_database: str, alembic: Alembic) -> None:
    alembic("upgrade", "0002_create_schema")
    with connect(empty_database) as database:
        database.execute(
            "INSERT INTO scoring_templates"
            " (name, is_builtin, rules, llm_prompt_base, llm_instruction_tags, created_by)"
            " VALUES ('Generic Base', true, '[]', 'edited', '[]', gen_random_uuid())"
        )

    result = alembic("upgrade", "head")

    assert result.returncode == 0, result.stderr
    with connect(empty_database) as database:
        prompts = database.execute(
            "SELECT llm_prompt_base FROM scoring_templates WHERE name = 'Generic Base'"
        )
        assert prompts.fetchall() == [("edited",)]
        total = database.execute("SELECT count(*) FROM scoring_templates")
        assert total.fetchall() == [(5,)]
