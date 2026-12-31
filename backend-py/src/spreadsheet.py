"""For files that people open in a spreadsheet."""

from __future__ import annotations

import re

NUMBER = re.compile(r"[+-]?[0-9][0-9.,]*")


def harmless[Cell: str | int](value: Cell) -> Cell | str:
    """A spreadsheet runs a CSV text that starts like a formula. The text can come from Jira."""
    if isinstance(value, str) and value[:1] in tuple("=+-@\t\r") and not NUMBER.fullmatch(value):
        return f"'{value}"
    return value
