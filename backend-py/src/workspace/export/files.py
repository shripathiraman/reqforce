"""Writes export files. Blocking, so call it in a thread."""

from __future__ import annotations

import csv
from collections.abc import Mapping, Sequence
from pathlib import Path
from uuid import UUID

from openpyxl import Workbook

from src.workspace.export.models import ExportFormat
from src.workspace.test_cases.models import TestCase, TestStep

DIRECTORY = Path("/tmp/reqforge_exports")
# Stub: the web app also offers PDF and Zephyr
EXTENSIONS = {ExportFormat.CSV: "csv", ExportFormat.EXCEL: "xlsx"}
MEDIA_TYPES = {
    ExportFormat.CSV: "text/csv",
    ExportFormat.EXCEL: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
}
HEADERS = ["ID", "Title", "Module", "Type", "Priority", "Status"]


def _row(test_case: TestCase) -> list[str | int]:
    return [
        test_case.test_case_id,
        test_case.title,
        test_case.module or "",
        test_case.type.value,
        test_case.priority.value,
        test_case.status.value,
    ]


def write_file(
    path: Path,
    file_format: ExportFormat,
    test_cases: Sequence[TestCase],
    steps: Mapping[UUID, Sequence[TestStep]],
) -> int:
    """Returns the size in bytes."""
    path.parent.mkdir(parents=True, exist_ok=True)
    if file_format == ExportFormat.EXCEL:
        workbook = Workbook(write_only=True)
        sheet = workbook.create_sheet("Test Cases")
        sheet.append([*HEADERS, "Steps"])
        for test_case in test_cases:
            lines = (
                f"{step.step_number}. {step.action} -> {step.expected_result}"
                for step in steps.get(test_case.id, [])
            )
            sheet.append([*_row(test_case), "\n".join(lines)])
        workbook.save(path)
    else:
        with path.open("w", newline="", encoding="utf-8") as file:
            writer = csv.writer(file)
            writer.writerow(HEADERS)
            writer.writerows(map(_row, test_cases))
    return path.stat().st_size


def delete_file(path: str | None) -> None:
    if path:
        Path(path).unlink(missing_ok=True)


def file_exists(path: str | None) -> bool:
    return bool(path) and Path(str(path)).exists()
