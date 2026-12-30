"""Writes export files. Blocking, so call it in a thread."""

from __future__ import annotations

import csv
import json
import re
from collections import Counter
from collections.abc import Iterable, Iterator, Mapping, Sequence
from datetime import UTC, datetime
from pathlib import Path
from typing import Any
from uuid import UUID

from openpyxl import Workbook
from openpyxl.styles import Font
from openpyxl.utils import get_column_letter

from src.workspace.export.models import ExportFormat
from src.workspace.export.schemas import ExportConfig
from src.workspace.test_cases.models import TestCase, TestCasePriority, TestCaseStatus, TestStep

DIRECTORY = Path("/tmp/reqforge_exports")
# PDF is out of scope
EXTENSIONS = {ExportFormat.CSV: "csv", ExportFormat.EXCEL: "xlsx", ExportFormat.ZEPHYR: "json"}
MEDIA_TYPES = {
    ExportFormat.CSV: "text/csv",
    ExportFormat.EXCEL: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ExportFormat.ZEPHYR: "application/json",
}
METADATA = ["Module", "Type", "Priority", "Status"]
STEP = ["Step #", "Action", "Input Data", "Expected Result", "Precondition"]
ZEPHYR_STATUS = {
    TestCaseStatus.PENDING_REVIEW: "Draft",
    TestCaseStatus.APPROVED: "Approved",
    TestCaseStatus.REJECTED: "Deprecated",
    TestCaseStatus.ARCHIVED: "Deprecated",
}
ZEPHYR_PRIORITY = {
    TestCasePriority.HIGH: "High",
    TestCasePriority.MEDIUM: "Normal",
    TestCasePriority.LOW: "Low",
}
NUMBER = re.compile(r"[+-]?[0-9][0-9.,]*")

type Steps = Mapping[UUID, Sequence[TestStep]]
type Cell = str | int


def _table(
    test_cases: Sequence[TestCase], steps: Steps, config: ExportConfig
) -> Iterator[list[Cell]]:
    """The header, then one row for each step. A test case without steps has one row too."""
    yield [
        "Test Case ID",
        "Title",
        *(METADATA if config.include_metadata else []),
        "Story",
        *(STEP if config.include_steps else []),
        *(["Tags"] if config.include_tags else []),
    ]
    for case in test_cases:
        about: list[Cell] = [case.test_case_id, case.title]
        if config.include_metadata:
            about += [case.module or "", case.type.value, case.priority.value, case.status.value]
        about.append(case.traceability_link or "")
        tags = ["; ".join(case.tags or [])] if config.include_tags else []
        if not config.include_steps:
            yield [*about, *tags]
            continue
        own: Sequence[TestStep | None] = steps.get(case.id) or [None]
        for step in own:
            yield [*about, *_step(step), *tags]


def _step(step: TestStep | None) -> list[Cell]:
    if step is None:
        return [""] * len(STEP)
    return [
        step.step_number,
        step.action,
        step.input_data or "",
        step.expected_result,
        step.precondition or "",
    ]


def _harmless(value: Cell) -> Cell:
    """A spreadsheet runs a CSV text that starts like a formula. The text can come from Jira."""
    if isinstance(value, str) and value[:1] in tuple("=+-@\t\r") and not NUMBER.fullmatch(value):
        return f"'{value}"
    return value


def _write_csv(path: Path, rows: Iterable[list[Cell]]) -> None:
    with path.open("w", newline="", encoding="utf-8") as file:
        csv.writer(file).writerows([_harmless(value) for value in row] for row in rows)


def _write_excel(path: Path, rows: Iterable[list[Cell]], test_cases: Sequence[TestCase]) -> None:
    workbook = Workbook()
    sheet = workbook.create_sheet("Test Cases", 0)
    for row_number, row in enumerate(rows, start=1):
        for column, value in enumerate(row, start=1):
            cell = sheet.cell(row_number, column, value)
            if isinstance(value, str):
                # Not a formula, whatever the text starts with
                cell.data_type = "s"
    for column, title in enumerate(next(sheet.iter_rows(max_row=1)), start=1):
        title.font = Font(bold=True)
        wide = title.value in ("Title", "Action", "Expected Result")
        sheet.column_dimensions[get_column_letter(column)].width = 45 if wide else 18
    sheet.freeze_panes = "A2"
    sheet.auto_filter.ref = sheet.dimensions

    summary = workbook.create_sheet("Summary", 1)
    summary.append(["Total Test Cases", len(test_cases)])
    for kind, count in Counter(case.type.value for case in test_cases).items():
        summary.append([f"Type: {kind}", count])
    for priority, count in Counter(case.priority.value for case in test_cases).items():
        summary.append([f"Priority: {priority}", count])
    summary.column_dimensions["A"].width = 25
    del workbook["Sheet"]
    workbook.save(path)


def _write_zephyr(
    path: Path, test_cases: Sequence[TestCase], steps: Steps, config: ExportConfig
) -> None:
    """The JSON that the NestJS backend wrote, for the import into Zephyr Scale or Xray."""
    cases = []
    for case in test_cases:
        own = steps.get(case.id, []) if config.include_steps else []
        custom: dict[str, Any] = {
            "testCaseId": case.test_case_id,
            "traceabilityLink": case.traceability_link or "",
            "type": case.type.value,
        }
        cases.append(
            {
                "name": case.title,
                "objective": case.title,
                "precondition": (own[0].precondition or "") if own else "",
                "folder": f"/{case.module}" if case.module else "/Imported",
                "status": ZEPHYR_STATUS[case.status],
                "priority": ZEPHYR_PRIORITY[case.priority],
                "labels": list(case.tags or []) if config.include_tags else [],
                "customFields": custom,
                "testScript": {
                    "type": "STEP_BY_STEP",
                    "steps": [
                        {
                            "description": step.action,
                            "testData": step.input_data or "",
                            "expectedResult": step.expected_result,
                        }
                        for step in own
                    ],
                },
            }
        )
    content = {
        "version": 1,
        "exportedAt": datetime.now(UTC).isoformat(),
        "source": "ReqForge",
        "testCases": cases,
    }
    path.write_text(json.dumps(content, indent=2, ensure_ascii=False), encoding="utf-8")


def write_file(
    path: Path,
    file_format: ExportFormat,
    test_cases: Sequence[TestCase],
    steps: Steps,
    config: ExportConfig,
) -> int:
    """Returns the size in bytes."""
    path.parent.mkdir(parents=True, exist_ok=True)
    if file_format == ExportFormat.ZEPHYR:
        _write_zephyr(path, test_cases, steps, config)
    elif file_format == ExportFormat.EXCEL:
        _write_excel(path, _table(test_cases, steps, config), test_cases)
    else:
        _write_csv(path, _table(test_cases, steps, config))
    return path.stat().st_size


def delete_file(path: str | None) -> None:
    if path:
        Path(path).unlink(missing_ok=True)


def file_exists(path: str | None) -> bool:
    return bool(path) and Path(str(path)).exists()
