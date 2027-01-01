"""The AI's story proposal as text, and what a draft in that form says."""

from __future__ import annotations

import re
from dataclasses import dataclass

from src.pipeline.requirement_scoring.schemas import RevisedStory

CRITERIA, CONSTRAINTS = "acceptance criteria", "constraints"
SECTION = re.compile(rf"({CRITERIA}|{CONSTRAINTS}):", re.IGNORECASE)
OTHER_PART = re.compile(r"(title|business value):", re.IGNORECASE)
MARKER = re.compile(r"(\d+[.)]|[-*•])\s+")


@dataclass(frozen=True)
class Requirement:
    description: str
    criteria: list[str]
    constraints: list[str]


def proposal_text(story: RevisedStory | None) -> str:
    if story is None:
        return ""
    criteria = "\n".join(f"{i}. {text}" for i, text in enumerate(story.acceptance_criteria, 1))
    constraints = "\n".join(f"- {text}" for text in story.constraints)
    parts = (
        story.title and f"Title: {story.title}",
        story.business_value and f"Business Value: {story.business_value}",
        criteria and f"Acceptance Criteria:\n{criteria}",
        constraints and f"Constraints:\n{constraints}",
    )
    return "\n\n".join(part for part in parts if part)


def _items(lines: list[str]) -> list[str]:
    """One per line. In a numbered or bulleted list, a line without a mark continues its item."""
    marked = any(MARKER.match(line) for line in lines)
    items: list[list[str]] = []
    for line in lines:
        mark = MARKER.match(line)
        if mark:
            items.append([line[mark.end() :]])
        elif marked and items:
            items[-1].append(line)
        else:
            items.append([line])
    # Joined once at the end, so that a very long draft stays quick
    return [" ".join(item) for item in items]


def read_draft(draft: str, stored: Requirement) -> Requirement:
    """A draft's own criteria and constraints stand in for the stored ones."""
    description: list[str] = []
    sections: dict[str, list[str]] = {}
    current = description
    for line in draft.splitlines():
        text = line.strip()
        heading = SECTION.fullmatch(text)
        if heading:
            current = sections.setdefault(heading[1].lower(), [])
            continue
        if OTHER_PART.match(text):
            current = description
        if current is description:
            description.append(line)
        elif text:
            current.append(text)
    return Requirement(
        "\n".join(description).strip(),
        _items(sections[CRITERIA]) if CRITERIA in sections else stored.criteria,
        _items(sections[CONSTRAINTS]) if CONSTRAINTS in sections else stored.constraints,
    )
