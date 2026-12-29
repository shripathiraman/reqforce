"""Behaviour of the standards gate, tested through its command line."""

from __future__ import annotations

import subprocess
import sys
from pathlib import Path

import pytest

CHECK = Path(__file__).with_name("check.py")
ADR = "docs/adr/0001-development-standards.md"


def git(repo: Path, *args: str) -> str:
    identity = ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false"]
    return subprocess.run(
        ["git", *identity, *args], cwd=repo, check=True, capture_output=True, text=True
    ).stdout


def write(repo: Path, path: str, text: str = "x\n") -> None:
    target = repo / path
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(text)


def commit(repo: Path, message: str) -> None:
    git(repo, "add", "-A")
    git(repo, "commit", "-m", message)


def run(repo: Path) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [sys.executable, str(CHECK), "--repo", str(repo), "--base", "base"],
        capture_output=True,
        text=True,
    )


@pytest.fixture
def repo(tmp_path: Path) -> Path:
    git(tmp_path, "init", "-q")
    write(tmp_path, ADR, "| Skill |\n|---|\n| `.claude/skills/tdd` |\n")
    write(tmp_path, ".claude/skills/tdd/SKILL.md")
    write(tmp_path, "backend-py/src/scoring.py")
    commit(tmp_path, "start")
    git(tmp_path, "tag", "base")
    return tmp_path


def test_production_code_without_a_test_is_rejected(repo: Path) -> None:
    write(repo, "backend-py/src/scoring.py", "changed\n")
    commit(repo, "change scoring")
    result = run(repo)
    assert result.returncode == 1
    assert "backend-py/src/scoring.py" in result.stdout


def test_production_code_with_a_test_is_accepted(repo: Path) -> None:
    write(repo, "backend-py/src/scoring.py", "changed\n")
    write(repo, "backend-py/tests/test_scoring.py")
    commit(repo, "change scoring")
    assert run(repo).returncode == 0


def test_a_backend_test_does_not_cover_a_frontend_change(repo: Path) -> None:
    write(repo, "frontend/src/pages/Login.tsx")
    write(repo, "backend-py/tests/test_scoring.py")
    commit(repo, "change login")
    result = run(repo)
    assert result.returncode == 1
    assert "frontend/src/pages/Login.tsx" in result.stdout


def test_a_stated_reason_excuses_a_change_without_a_test(repo: Path) -> None:
    write(repo, "backend-py/src/scoring.py", "# comment\n")
    commit(repo, "explain scoring\n\nTests-Not-Needed: comment only")
    assert run(repo).returncode == 0


def test_an_empty_reason_excuses_nothing(repo: Path) -> None:
    write(repo, "backend-py/src/scoring.py", "# comment\n")
    commit(repo, "explain scoring\n\nTests-Not-Needed:\n\nmore text")
    assert run(repo).returncode == 1


def test_a_skill_named_in_the_adr_must_be_in_the_repository(repo: Path) -> None:
    write(repo, ADR, "| `.claude/skills/tdd` |\n| `.claude/skills/missing` |\n")
    commit(repo, "name a skill")
    result = run(repo)
    assert result.returncode == 1
    assert "missing" in result.stdout


def test_a_skill_in_the_repository_must_be_named_in_the_adr(repo: Path) -> None:
    write(repo, ".claude/skills/unrecorded/SKILL.md")
    commit(repo, "add a skill")
    result = run(repo)
    assert result.returncode == 1
    assert "unrecorded" in result.stdout
