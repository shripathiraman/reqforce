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
    alembic("upgrade", "0002_create_schema")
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


def test_a_new_database_has_the_built_in_templates(empty_database: str, alembic: Alembic) -> None:
    result = alembic("upgrade", "head")

    assert result.returncode == 0, result.stderr
    with connect(empty_database) as database:
        templates = database.execute(
            "SELECT name, is_standard, jsonb_array_length(rules) FROM scoring_templates"
        ).fetchall()
    assert set(templates) == {
        ("Company standard", True, 7),
        ("Financial Services", False, 4),
        ("Healthcare / HIPAA", False, 4),
        ("Gaming", False, 4),
        ("E-commerce", False, 4),
    }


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
            "SELECT llm_prompt_base FROM scoring_templates WHERE is_standard"
        )
        assert prompts.fetchall() == [("edited",)]
        total = database.execute("SELECT count(*) FROM scoring_templates")
        assert total.fetchall() == [(5,)]


ABOUT = "SELECT name, llm_prompt_base, version FROM scoring_templates WHERE NOT is_standard"


def test_built_in_rule_sets_only_say_what_the_projects_are_about(
    empty_database: str, alembic: Alembic
) -> None:
    result = alembic("upgrade", "head")

    assert result.returncode == 0, result.stderr
    with connect(empty_database) as database:
        about = {name: text for name, text, _ in database.execute(ABOUT).fetchall()}
    assert "PCI-DSS" in about["Financial Services"]
    assert "HIPAA" in about["Healthcare / HIPAA"]
    assert "frame rate" in about["Gaming"]
    assert "checkout" in about["E-commerce"]
    # The scoring prompt alone says what to do, how far to adjust and what to answer
    for text in about.values():
        for instruction in ("You are", "Your task", "adjust", "JSON", "-1", "lower the score"):
            assert instruction not in text


def test_a_rule_set_text_that_a_person_edited_stays(
    empty_database: str, alembic: Alembic
) -> None:
    alembic("upgrade", "0010_last_sign_in")
    with connect(empty_database) as database:
        # A copy of a built-in set has its text, and nobody has edited it
        database.execute(
            "INSERT INTO scoring_templates"
            " (name, rules, llm_prompt_base, llm_instruction_tags, created_by)"
            " SELECT 'Gaming copy', rules, llm_prompt_base, '[]', created_by"
            " FROM scoring_templates WHERE name = 'Gaming'"
        )
        database.execute(
            "UPDATE scoring_templates SET llm_prompt_base = 'Ours' WHERE name = 'E-commerce'"
        )

    result = alembic("upgrade", "head")

    assert result.returncode == 0, result.stderr
    with connect(empty_database) as database:
        sets = {name: (text, version) for name, text, version in database.execute(ABOUT)}
    assert sets["E-commerce"] == ("Ours", 1)
    assert sets["Gaming copy"] == sets["Gaming"]
    assert "Your task" not in sets["Gaming"][0]
    # A new version, which each later score records
    assert sets["Gaming"][1] == 2


LIMIT_WORDS = (
    "SELECT jsonb_path_query_array(rules,"
    " '$[*] ? (@.id == \"rule-generic-constraints-defined\").conditions[*].value')"
    " FROM scoring_templates WHERE is_standard"
)


def test_a_limit_can_still_be_a_minimum_or_a_maximum(
    empty_database: str, alembic: Alembic
) -> None:
    # "min" and "max" are now whole words, so these two need their own
    assert alembic("upgrade", "head").returncode == 0

    with connect(empty_database) as database:
        [(words,)] = database.execute(LIMIT_WORDS).fetchall()
    assert {"min", "minimum", "max", "maximum"} <= set(words)


def test_a_limit_check_that_a_person_edited_stays(empty_database: str, alembic: Alembic) -> None:
    alembic("upgrade", "0011_rule_set_facts")
    with connect(empty_database) as database:
        database.execute(
            "UPDATE scoring_templates SET rules = jsonb_set(rules, '{6,name}', '\"Ours\"')"
            " WHERE is_standard"
        )
        before = database.execute(LIMIT_WORDS).fetchall()

    assert alembic("upgrade", "head").returncode == 0

    with connect(empty_database) as database:
        assert database.execute(LIMIT_WORDS).fetchall() == before
