"""Test cases as a Gherkin feature file.

The precondition is the Given, the action the When and the expected result the Then. The test case
drawer shows the same text, see frontend/src/utils/scenario.ts.
"""

from __future__ import annotations

import re
from collections.abc import Iterator, Mapping, Sequence
from uuid import UUID

from src.workspace.export.schemas import ExportConfig
from src.workspace.test_cases.models import TestCase, TestStep

# A keyword that the writer of a step put in front, which is added here already
KEYWORD = re.compile(r"^(?:Given|GIVEN|When|WHEN|Then|THEN|And|AND|But|BUT)\b[:,]?\s*")
NOTE = re.compile(r"^Assumption\s*:", re.IGNORECASE)


def _one_line(text: str) -> str:
    return " ".join(text.split())


def _clauses(keyword: str, texts: Sequence[str | None]) -> Iterator[str]:
    for text in texts:
        for raw in (text or "").splitlines():
            line = KEYWORD.sub("", raw.strip())
            if not line:
                continue
            if NOTE.match(line):
                yield f"# {line}"
                continue
            yield f"{keyword} {line}"
            keyword = "And"


def _tags(case: TestCase, config: ExportConfig) -> str:
    names = [f"TC-{case.test_case_id}", case.traceability_link or ""]
    if config.include_metadata:
        names += [case.type.value, case.priority.value]
    if config.include_tags:
        names += case.tags or []
    # A tag ends at a space
    return " ".join(f"@{'-'.join(name.split())}" for name in names if name.strip())


def _scenario(case: TestCase, steps: Sequence[TestStep]) -> Iterator[str]:
    yield f"Scenario: {_one_line(case.title)}"
    yield from _clauses("Given", [step.precondition for step in steps])
    for step in steps:
        yield from _clauses("When", [step.action])
        if value := _one_line(step.input_data or ""):
            yield f"And the input is: {value}"
        yield from _clauses("Then", [step.expected_result])


def write_feature(
    test_cases: Sequence[TestCase],
    steps: Mapping[UUID, Sequence[TestStep]],
    config: ExportConfig,
) -> str:
    stories = dict.fromkeys(case.traceability_link for case in test_cases)
    named = ", ".join(story for story in stories if story)
    lines = [f"Feature: Test cases{f' for {named}' if named else ''}"]
    for case in test_cases:
        own = steps.get(case.id, []) if config.include_steps else []
        lines += ["", f"  {_tags(case, config)}"]
        scenario = _scenario(case, own)
        lines.append(f"  {next(scenario)}")
        lines += [f"    {line}" for line in scenario]
    return "\n".join(lines) + "\n"
