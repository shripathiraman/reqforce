"""Expected values come from docs/specs/quality-rules.md."""

from __future__ import annotations

import json
from collections.abc import Callable
from typing import Any
from uuid import UUID, uuid4

import pytest
from httpx import AsyncClient
from tests.conftest import SignIn
from tests.fake_llm import Execute

API = "/api/v1"
URL = f"{API}/quality-rules"
Headers = dict[str, str]


def check(name: str, word: str, must_have: bool = False, field: str = "title") -> dict[str, Any]:
    return {
        "id": name,
        "name": name,
        "mustHave": must_have,
        "conditions": [{"field": field, "operator": "contains", "value": word}],
    }


@pytest.fixture
async def lead(sign_in: SignIn) -> Headers:
    return await sign_in("Lea", "qa_lead")


@pytest.fixture
def project(migrated_client: AsyncClient, execute: Execute) -> Callable[[str], str]:
    def add(key: str) -> str:
        project_id = uuid4()
        execute(
            "INSERT INTO jira_projects (id, project_key, project_name, created_by)"
            " VALUES (%s, %s, %s, %s)",
            project_id,
            key,
            f"{key} project",
            uuid4(),
        )
        return str(project_id)

    return add


@pytest.fixture
def ticket(execute: Execute) -> Callable[..., UUID]:
    def add(project_id: str, key: str, title: str, scored: bool = True) -> UUID:
        ticket_id = uuid4()
        execute(
            "INSERT INTO jira_tickets (id, jira_key, jira_id, project_id, summary,"
            " requirement_score, requirement_scored_at) VALUES (%s, %s, %s, %s, %s, %s, now())",
            ticket_id,
            key,
            key,
            project_id,
            title,
            5 if scored else None,
        )
        return ticket_id

    return add


class Rules:
    """The page, as the lead uses it."""

    def __init__(self, client: AsyncClient, headers: Headers) -> None:
        self.client, self.headers = client, headers

    async def read(self) -> dict[str, Any]:
        response = await self.client.get(URL, headers=self.headers)
        assert response.status_code == 200, response.text
        body: dict[str, Any] = response.json()
        return body

    async def set_standard(self, *checks: dict[str, Any]) -> None:
        version = (await self.read())["standard"]["version"]
        response = await self.client.put(
            f"{URL}/standard", headers=self.headers, json={"checks": checks, "version": version}
        )
        assert response.status_code == 200, response.text

    async def add(self, name: str, *checks: dict[str, Any], projects: tuple[str, ...] = ()) -> Any:
        response = await self.client.post(
            f"{URL}/rule-sets",
            headers=self.headers,
            json={"name": name, "checks": checks, "projectIds": projects},
        )
        assert response.status_code == 201, response.text
        return response.json()

    async def used_by(self) -> dict[str, str]:
        page = await self.read()
        names = {rule_set["id"]: rule_set["name"] for rule_set in page["ruleSets"]}
        return {
            project["key"]: names.get(project["ruleSetId"], "standard")
            for project in page["projects"]
        }

    async def score(self, ticket_id: UUID) -> dict[str, Any]:
        path = f"{API}/requirement-scoring/{ticket_id}/score"
        response = await self.client.post(path, headers=self.headers)
        assert response.status_code == 200, response.text
        body: dict[str, Any] = response.json()
        return body


@pytest.fixture
def rules(migrated_client: AsyncClient, lead: Headers) -> Rules:
    return Rules(migrated_client, lead)


async def test_a_new_installation_has_a_standard_and_four_rule_sets(rules: Rules) -> None:
    page = await rules.read()

    assert page["standard"]["name"] == "Company standard"
    assert [check["name"] for check in page["standard"]["checks"]] == [
        "Says who it is for",
        "Says why they want it",
        "Benefit can be measured",
        "Has acceptance criteria",
        "Has at least 3 acceptance criteria",
        "Covers what happens when something goes wrong",
        "Names a limit, such as speed or security",
    ]
    assert not any(check["mustHave"] for check in page["standard"]["checks"])
    # Only their extra checks
    assert {rule_set["name"]: len(rule_set["checks"]) for rule_set in page["ruleSets"]} == {
        "E-commerce": 4,
        "Financial Services": 4,
        "Gaming": 4,
        "Healthcare / HIPAA": 4,
    }


async def test_every_check_counts_the_same(
    rules: Rules, project: Callable[[str], str], ticket: Callable[..., UUID]
) -> None:
    await rules.set_standard(check("A", "log"), check("B", "in"), check("C", "pay"))
    dm = project("DM")
    await rules.add("Payments", check("D", "card"), projects=(dm,))
    log_in = ticket(dm, "DM-1", "Log in")

    body = await rules.score(log_in)

    # 2 of 4 is 4.5 of 9, and half rounds up
    assert body["requirementScore"] == 5
    assert body["requirementEvaluation"]["checks"] == [
        {"name": "A", "met": True, "mustHave": False},
        {"name": "B", "met": True, "mustHave": False},
        {"name": "C", "met": False, "mustHave": False, "needs": '"pay" in the title'},
        {"name": "D", "met": False, "mustHave": False, "needs": '"card" in the title'},
    ]


async def test_a_project_without_settings_follows_the_standard(
    rules: Rules, project: Callable[[str], str], ticket: Callable[..., UUID]
) -> None:
    log_in = ticket(project("DM"), "DM-1", "Log in")

    await rules.set_standard(check("A", "log"))
    assert (await rules.score(log_in))["requirementScore"] == 9
    await rules.set_standard(check("A", "log"), check("B", "pay"), check("C", "pay"))

    assert (await rules.score(log_in))["requirementScore"] == 3


async def test_one_rule_set_serves_many_projects(
    rules: Rules, project: Callable[[str], str], lead: Headers
) -> None:
    dm, ops, web = project("DM"), project("OPS"), project("WEB")

    payments = await rules.add("Payments", check("D", "card"), projects=(dm, ops))
    assert await rules.used_by() == {"DM": "Payments", "OPS": "Payments", "WEB": "standard"}

    changed = await rules.client.put(
        f"{URL}/rule-sets/{payments['id']}",
        headers=lead,
        json={
            "name": "Cards",
            "checks": [check("D", "card", must_have=True)],
            "projectIds": [ops, web],
            "version": payments["version"],
        },
    )

    assert changed.status_code == 200, changed.text
    assert changed.json()["checks"][0]["mustHave"] is True
    assert await rules.used_by() == {"DM": "standard", "OPS": "Cards", "WEB": "Cards"}


async def test_a_deleted_rule_set_gives_its_projects_back_to_the_standard(
    rules: Rules, project: Callable[[str], str], lead: Headers
) -> None:
    payments = await rules.add("Payments", projects=(project("DM"),))

    response = await rules.client.delete(f"{URL}/rule-sets/{payments['id']}", headers=lead)

    assert response.status_code == 204
    assert await rules.used_by() == {"DM": "standard"}
    standard = (await rules.read())["standard"]
    refused = await rules.client.delete(f"{URL}/rule-sets/{standard['id']}", headers=lead)
    assert refused.status_code == 404


async def test_a_copy_takes_the_ai_instructions_along(
    rules: Rules, lead: Headers, execute: Execute
) -> None:
    gaming = next(r for r in (await rules.read())["ruleSets"] if r["name"] == "Gaming")

    copy = await rules.client.post(
        f"{URL}/rule-sets",
        headers=lead,
        json={"name": "Mobile games", "checks": gaming["checks"], "copyOf": gaming["id"]},
    )

    assert copy.status_code == 201, copy.text
    assert copy.json()["checks"] == gaming["checks"]
    [(same,)] = execute(
        "SELECT count(DISTINCT llm_prompt_base) FROM scoring_templates"
        " WHERE name IN ('Gaming', 'Mobile games')"
    )
    assert same == 1


async def test_a_stale_page_does_not_overwrite_a_newer_change(rules: Rules, lead: Headers) -> None:
    stale = (await rules.read())["standard"]["version"]
    await rules.set_standard(check("Theirs", "x"))

    response = await rules.client.put(
        f"{URL}/standard", headers=lead, json={"checks": [check("Mine", "x")], "version": stale}
    )

    assert response.status_code == 409
    assert [c["name"] for c in (await rules.read())["standard"]["checks"]] == ["Theirs"]


@pytest.mark.parametrize(
    ("change", "status"),
    [
        ({"checks": []}, 422),
        ({"checks": [{**check("A", ""), "name": "A"}]}, 422),
        ({"checks": [check(" ", "x")]}, 422),
        ({"checks": [check("A", "x"), check("A", "y")]}, 422),
        (
            {
                "checks": [
                    {
                        **check("A", "x"),
                        "conditions": [
                            {"field": "title", "operator": "greaterThan", "value": "many"}
                        ],
                    }
                ]
            },
            422,
        ),
    ],
    ids=["no checks", "no word", "no name", "same id twice", "not a number"],
)
async def test_a_standard_that_makes_no_sense_is_refused(
    rules: Rules, lead: Headers, change: dict[str, Any], status: int
) -> None:
    response = await rules.client.put(
        f"{URL}/standard", headers=lead, json={"version": 1, **change}
    )

    assert response.status_code == status


async def test_two_rule_sets_cannot_have_the_same_name(rules: Rules, lead: Headers) -> None:
    response = await rules.client.post(
        f"{URL}/rule-sets", headers=lead, json={"name": "gaming ", "checks": []}
    )

    assert response.status_code == 409
    assert "Gaming" in response.json()["message"]


async def test_a_rule_set_with_an_unknown_project_is_not_saved(rules: Rules, lead: Headers) -> None:
    response = await rules.client.post(
        f"{URL}/rule-sets",
        headers=lead,
        json={"name": "Payments", "checks": [], "projectIds": [str(uuid4())]},
    )

    assert response.status_code == 404
    assert "Payments" not in {r["name"] for r in (await rules.read())["ruleSets"]}


async def test_others_can_look_but_not_change(
    rules: Rules, project: Callable[[str], str], sign_in: SignIn, execute: Execute
) -> None:
    dm = project("DM")
    project("SECRET")
    tester = await sign_in("Bob", "qa_tester")
    execute(
        "INSERT INTO project_members (project_key, user_id, added_by)"
        " SELECT 'DM', id, id FROM users WHERE email = 'bob@example.com'"
    )

    page = await rules.client.get(URL, headers=tester)

    assert [p["key"] for p in page.json()["projects"]] == ["DM"]
    body = {"checks": [check("A", "x")], "version": 1, "name": "X", "projectIds": []}
    any_id = uuid4()
    answers = [
        await rules.client.put(f"{URL}/standard", headers=tester, json=body),
        await rules.client.post(f"{URL}/rule-sets", headers=tester, json=body),
        await rules.client.put(f"{URL}/rule-sets/{any_id}", headers=tester, json=body),
        await rules.client.delete(f"{URL}/rule-sets/{any_id}", headers=tester),
        await rules.client.put(
            f"{URL}/projects/{dm}", headers=tester, json={"ruleSetId": None}
        ),
        await rules.client.post(f"{URL}/preview", headers=tester, json=body),
        await rules.client.put(
            f"{URL}/limits", headers=tester, json={"rejectedUpTo": 1, "readyFrom": 2}
        ),
    ]
    assert {answer.status_code for answer in answers} == {403}


async def test_the_score_limits_count_for_every_project(
    rules: Rules, project: Callable[[str], str], ticket: Callable[..., UUID], execute: Execute
) -> None:
    dm = project("DM")
    log_in = ticket(dm, "DM-1", "Log in")
    await rules.set_standard(check("A", "log"), check("B", "pay"))
    assert (await rules.read())["limits"] == {"rejectedUpTo": 3, "readyFrom": 8}

    async def next_step(rejected_up_to: int, ready_from: int) -> str:
        limits = {"rejectedUpTo": rejected_up_to, "readyFrom": ready_from}
        saved = await rules.client.put(f"{URL}/limits", headers=rules.headers, json=limits)
        assert saved.json() == limits, saved.text
        assert (await rules.read())["limits"] == limits
        preview = await rules.client.post(
            f"{URL}/preview",
            headers=rules.headers,
            json={"standard": True, "checks": [check("A", "log"), check("B", "pay")]},
        )
        step: str = preview.json()["tickets"][0]["after"]["next"]
        return step

    # 1 of 2 checks is 5
    assert (await rules.score(log_in))["requirementScore"] == 5
    assert await next_step(4, 6) == "review_required"
    assert await next_step(4, 5) == "generation_queued"
    assert await next_step(5, 6) == "rejected"
    entries = execute(
        "SELECT entity_id, after_snapshot -> 'value' FROM audit_logs"
        " WHERE entity_id = 'Score Limits' ORDER BY created_at DESC LIMIT 1"
    )
    assert entries == [("Score Limits", {"rejectedUpTo": 5, "readyFrom": 6})]


@pytest.mark.parametrize("limits", [(5, 5), (6, 3), (-1, 5), (3, 10)])
async def test_score_limits_that_make_no_sense_are_refused(
    rules: Rules, limits: tuple[int, int]
) -> None:
    response = await rules.client.put(
        f"{URL}/limits",
        headers=rules.headers,
        json={"rejectedUpTo": limits[0], "readyFrom": limits[1]},
    )

    assert response.status_code == 422
    assert (await rules.read())["limits"] == {"rejectedUpTo": 3, "readyFrom": 8}


async def test_a_project_follows_its_rule_set_whatever_it_had_of_its_own(
    rules: Rules, project: Callable[[str], str], ticket: Callable[..., UUID], execute: Execute
) -> None:
    dm = project("DM")
    log_in = ticket(dm, "DM-1", "Log in")
    await rules.set_standard(check("A", "log"))
    await rules.add("Payments", check("B", "pay"), projects=(dm,))
    # As the SCORING panel of Connector Settings did until 2026-12-31
    execute(
        "UPDATE project_scoring_configs SET threshold_refinement = 1, rule_overrides = %s",
        json.dumps([check("C", "nothing")]),
    )

    scored = await rules.score(log_in)

    checks = scored["requirementEvaluation"]["checks"]
    assert [(c["name"], c["met"]) for c in checks] == [("A", True), ("B", False)]
    preview = await rules.client.post(
        f"{URL}/preview", headers=rules.headers, json={"checks": [], "projectIds": [dm]}
    )
    assert preview.json()["tickets"][0]["before"] == {
        "met": 1,
        "total": 2,
        "score": 5,
        "next": "review_required",
    }


async def test_the_preview_shows_both_scores_and_saves_nothing(
    rules: Rules, project: Callable[[str], str], ticket: Callable[..., UUID], execute: Execute
) -> None:
    dm, ops = project("DM"), project("OPS")
    await rules.set_standard(check("A", "log"))
    await rules.add("Payments", check("D", "card"), projects=(ops,))
    ticket(dm, "DM-1", "Log in")
    ticket(ops, "OPS-1", "Log in with a card")
    ticket(ops, "OPS-2", "Never scored", scored=False)

    response = await rules.client.post(
        f"{URL}/preview",
        headers=rules.headers,
        json={"standard": True, "checks": [check("A", "log"), check("B", "pay", True)]},
    )

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["projects"] == 2
    assert sorted(body["tickets"], key=lambda t: t["key"]) == [
        {
            "key": "DM-1",
            "title": "Log in",
            "before": {"met": 1, "total": 1, "score": 9, "next": "generation_queued"},
            "after": {"met": 1, "total": 2, "score": 5, "next": "review_required"},
        },
        {
            "key": "OPS-1",
            "title": "Log in with a card",
            "before": {"met": 2, "total": 2, "score": 9, "next": "generation_queued"},
            "after": {"met": 2, "total": 3, "score": 6, "next": "review_required"},
        },
    ]
    assert [c["name"] for c in (await rules.read())["standard"]["checks"]] == ["A"]
    assert set(execute("SELECT requirement_score FROM jira_tickets")) == {(5,), (None,)}


async def test_the_preview_of_a_rule_set_covers_the_ticked_projects(
    rules: Rules, project: Callable[[str], str], ticket: Callable[..., UUID]
) -> None:
    dm = project("DM")
    ticket(dm, "DM-1", "Log in")
    ticket(project("OPS"), "OPS-1", "Log in")
    await rules.set_standard(check("A", "log"))

    response = await rules.client.post(
        f"{URL}/preview",
        headers=rules.headers,
        json={"checks": [check("D", "card")], "projectIds": [dm]},
    )

    body = response.json()
    assert body["projects"] == 1
    assert [(t["key"], t["after"]["met"], t["after"]["total"]) for t in body["tickets"]] == [
        ("DM-1", 1, 2)
    ]


async def test_the_lead_keeps_the_ai_instructions_with_the_rule_set(
    rules: Rules, lead: Headers, sign_in: SignIn
) -> None:
    created = await rules.client.post(
        f"{URL}/rule-sets",
        headers=lead,
        json={"name": "Payments", "checks": [], "instructions": "Cards need 3-D Secure."},
    )
    assert created.status_code == 201, created.text
    payments = created.json()
    path = f"{URL}/rule-sets/{payments['id']}"
    change = {"name": "Payments", "checks": [], "projectIds": []}

    renamed = await rules.client.put(
        path, headers=lead, json={**change, "version": payments["version"]}
    )
    # Left out, so they stay
    assert renamed.json()["instructions"] == "Cards need 3-D Secure."
    rewritten = await rules.client.put(
        path,
        headers=lead,
        json={**change, "version": renamed.json()["version"], "instructions": "Refunds too."},
    )
    assert rewritten.status_code == 200, rewritten.text

    # A BA reads them on the page
    rules.headers = await sign_in("Bea", "qa_tester")
    page = await rules.read()
    [shown] = [r["instructions"] for r in page["ruleSets"] if r["name"] == "Payments"]
    assert shown == "Refunds too."
    assert page["standard"]["instructions"] == ""


def test_a_check_of_the_standard_that_someone_edited_stays(
    empty_database: str, alembic: Any, execute: Execute
) -> None:
    alembic("upgrade", "0008_user_sessions")
    execute(
        "UPDATE scoring_templates SET rules = jsonb_set(rules, '{0,name}', '\"Ours\"')"
        " WHERE name = 'Generic Base'"
    )

    assert alembic("upgrade", "head").returncode == 0

    names = "SELECT jsonb_path_query_array(rules, '$[*].name') FROM scoring_templates WHERE "
    [(after,)] = execute(names + "is_standard")
    assert after[:2] == ["Ours", "Benefit can be measured"]
    assert alembic("downgrade", "0008_user_sessions").returncode == 0
    [(before,)] = execute(names + "name = 'Generic Base'")
    assert before[:2] == ["Ours", "Quantified Business Value"]


def test_checks_get_points_back_on_a_downgrade(
    empty_database: str, alembic: Any, execute: Execute
) -> None:
    alembic("upgrade", "head")
    execute(
        "UPDATE scoring_templates SET rules = %s WHERE name = 'Gaming'",
        json.dumps([check("New", "x")]),
    )

    assert alembic("downgrade", "0008_user_sessions").returncode == 0

    assert execute("SELECT rules->0->'points' FROM scoring_templates WHERE name = 'Gaming'") == [
        (1,)
    ]


async def test_a_rule_set_cannot_replace_a_check_of_the_standard(
    rules: Rules, lead: Headers
) -> None:
    await rules.set_standard(check("A", "log"))
    own = await rules.add("Payments", check("D", "card"))
    message = '"A" has the ID of a check in the company standard. A rule set can only add checks.'

    created = await rules.client.post(
        f"{URL}/rule-sets",
        headers=lead,
        json={"name": "Loose", "checks": [check("A", "anything")], "projectIds": []},
    )
    saved = await rules.client.put(
        f"{URL}/rule-sets/{own['id']}",
        headers=lead,
        json={
            "name": "Payments",
            "checks": [check("D", "card"), check("A", "anything")],
            "projectIds": [],
            "version": own["version"],
        },
    )

    for response in (created, saved):
        assert response.status_code == 409, response.text
        assert response.json()["message"] == message


async def test_the_standard_cannot_take_the_id_of_a_check_of_a_rule_set(
    rules: Rules, lead: Headers
) -> None:
    await rules.set_standard(check("A", "log"))
    await rules.add("Payments", check("D", "card"))
    version = (await rules.read())["standard"]["version"]

    response = await rules.client.put(
        f"{URL}/standard",
        headers=lead,
        json={"checks": [check("A", "log"), check("D", "pay")], "version": version},
    )

    assert response.status_code == 409, response.text
    assert response.json()["message"] == (
        '"D" has the ID of a check in the rule set "Payments". Give the new check its own ID.'
    )
