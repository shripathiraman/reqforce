"""Stands in for Jira Cloud."""

from __future__ import annotations

import json
import re
from collections.abc import Callable
from typing import Any

import httpx
from httpx import AsyncClient

API = "/api/v1/jira"
Headers = dict[str, str]


def issue(key: str, summary: str, **fields: Any) -> dict[str, Any]:
    return {
        "id": key.replace("-", "0"),
        "key": key,
        "fields": {
            "summary": summary,
            "description": None,
            "status": {"name": "To Do"},
            "priority": {"name": "Medium"},
            "issuetype": {"name": "Story"},
            "labels": [],
            **fields,
        },
    }


class FakeJira:
    """Jira Cloud, as far as the sync uses it. Two tickets fit on a page."""

    def __init__(self) -> None:
        self.issues: dict[str, list[dict[str, Any]]] = {}
        self.searches: list[dict[str, Any]] = []
        self.during_search: Callable[[], Any] = lambda: None

    def handle(self, request: httpx.Request) -> httpx.Response:
        if request.url.path.startswith("/rest/api/3/project/"):
            known = request.url.path.rsplit("/", 1)[1] in self.issues
            return httpx.Response(200 if known else 404, json={})
        body = json.loads(request.content)
        self.searches.append(body)
        self.during_search()
        match = re.match(r'project = "(\w+)"', body["jql"])
        assert match
        if match[1] == "BAD":
            return httpx.Response(400, json={"errorMessages": ["The project is archived."]})
        found = self.issues.get(match[1], [])
        start = int(body.get("nextPageToken", 0))
        page: dict[str, Any] = {"issues": found[start : start + 2]}
        if start + 2 < len(found):
            page["nextPageToken"] = str(start + 2)
        return httpx.Response(200, json=page)

    def client(self) -> AsyncClient:
        return AsyncClient(transport=httpx.MockTransport(self.handle))
