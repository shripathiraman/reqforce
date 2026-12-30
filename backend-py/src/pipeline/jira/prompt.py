"""The text of a ticket as the model reads it."""

from __future__ import annotations

from collections.abc import Callable
from typing import Any
from xml.sax.saxutils import escape

from src.pipeline.jira.client import field_text
from src.pipeline.jira.schemas import FieldAssignment

TAGS = {"acceptanceCriteria": "acceptance_criteria", "storyPoints": "story_points"}
# What the parser gets when a project has no assignments.
DEFAULT_FIELDS = ("description", "comments", "priority", "labels")


def tag_of(field: FieldAssignment) -> str:
    column = field.mapTo or field.id
    return TAGS.get(column, column)


def shown_fields(assignments: list[FieldAssignment]) -> list[FieldAssignment]:
    """The fields in the prompt. The summary is not one: it always sits at the ticket root."""
    chosen = assignments or [FieldAssignment(id=i, role="primary") for i in DEFAULT_FIELDS]
    return [f for f in chosen if f.id != "summary" and f.role != "excluded"]


def element(tag: str, value: Any) -> list[str]:
    if tag == "acceptance_criteria":
        criteria = value if isinstance(value, list) else [value]
        inner = [f"  <criterion>{escape(field_text(c))}</criterion>" for c in criteria]
        return [f"<{tag}>", *inner, f"</{tag}>"]
    return f"<{tag}>{escape(field_text(value))}</{tag}>".split("\n")


def ticket_prompt(
    key: str,
    summary: str,
    assignments: list[FieldAssignment],
    value_of: Callable[[FieldAssignment], Any],
    placeholder: str = "",
) -> tuple[str, list[str]]:
    """The prompt, and the IDs of the fields without a value. `placeholder` follows their tag."""
    empty: list[str] = []
    sections: dict[str, list[str]] = {"primary": [], "context": []}
    for field in shown_fields(assignments):
        tag, value = tag_of(field), value_of(field)
        if field_text(value):
            sections[field.role] += element(tag, value)
            continue
        empty.append(field.id)
        if placeholder:
            sections[field.role].append(f"<!-- {tag}: {placeholder} -->")

    lines = [
        "<ticket>",
        f"  <key>{escape(key)}</key>",
        f"  <summary>{escape(summary)}</summary>",
    ]
    for name, content in sections.items():
        if content:
            indented = [f"    {line}" for line in content]
            lines += [f"  <{name}_fields>", *indented, f"  </{name}_fields>"]
    lines.append("</ticket>")
    text = "Parse the following Jira ticket and extract structured fields:\n\n" + "\n".join(lines)
    return text, empty
