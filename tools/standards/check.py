"""Fail a pull request that breaks a rule in docs/adr/0001-development-standards.md.

Usage: python tools/standards/check.py --base origin/feat/fastapi-migration
"""

from __future__ import annotations

import argparse
import re
import subprocess
import sys
from pathlib import Path

ADR = "docs/adr/0001-development-standards.md"
SKILLS = ".claude/skills"
ADR_SKILL = re.compile(r"`\.claude/skills/([a-z0-9-]+)`")
SOURCE_SUFFIXES = (".py", ".ts", ".tsx", ".js", ".jsx")
TEST_EXEMPTION = re.compile(r"^Tests-Not-Needed:[ \t]*\S", re.MULTILINE)


def git(repo: Path, *args: str) -> str:
    return subprocess.run(
        ["git", *args], cwd=repo, check=True, capture_output=True, text=True
    ).stdout


def is_test(path: str) -> bool:
    return path.startswith(("backend-py/tests/", "frontend/src/__tests__/"))


def is_source(path: str) -> bool:
    return path.startswith(("backend-py/src/", "frontend/src/")) and path.endswith(SOURCE_SUFFIXES)


def untested_changes(changed: list[str]) -> list[str]:
    """Source files changed in an app whose tests did not change with them."""
    tested_apps = {f.split("/")[0] for f in changed if is_test(f)}
    return [
        f for f in changed if is_source(f) and not is_test(f) and f.split("/")[0] not in tested_apps
    ]


def skill_mismatches(repo: Path) -> list[str]:
    """Skills that the ADR and the repository do not agree on."""
    named = set(ADR_SKILL.findall((repo / ADR).read_text(encoding="utf-8")))
    present = {f.parent.name for f in (repo / SKILLS).glob("*/SKILL.md")}
    return [f"{SKILLS}/{s}: required by the ADR but missing" for s in sorted(named - present)] + [
        f"{SKILLS}/{s}: not recorded in {ADR}" for s in sorted(present - named)
    ]


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repo", type=Path, default=Path.cwd())
    parser.add_argument("--base", required=True, help="git ref the change will merge into")
    args = parser.parse_args()

    changed = git(args.repo, "diff", "--name-only", f"{args.base}...HEAD").splitlines()
    messages = git(args.repo, "log", "--format=%B", f"{args.base}..HEAD")

    problems = skill_mismatches(args.repo)
    if not TEST_EXEMPTION.search(messages):
        problems += [f"{f}: changed without a test" for f in untested_changes(changed)]
    print("\n".join(problems) or "Development standards: OK")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
