"""Curated ReqForge evaluation dataset (mirrors PromptAnalyzer's datasetItems.ts)."""

from __future__ import annotations

from typing import Any

DEFAULT_DATASET_NAME = "reqforge-eval-dev"
DEFAULT_DATASET_VERSION = "v1"

DATASET_ITEMS: list[dict[str, Any]] = [
    {
        "id": "rf-eval-001",
        "kind": "good",
        "input": {
            "test_case": {
                "test_case_id": "TC-001",
                "title": "Valid login redirects user to dashboard",
                "steps": [
                    {"step_number": 1, "action": "Navigate to login page"},
                    {"step_number": 2, "action": "Enter valid email and password"},
                    {
                        "step_number": 3,
                        "action": "Click submit button",
                        "expected_result": "User is redirected to dashboard",
                    },
                ],
                "expected_result": "Dashboard loads with user profile visible",
                "module": "auth",
                "type": "positive",
                "priority": "high",
                "tags": ["login", "dashboard", "auth"],
            },
            "requirement_text": "User should login with valid email and password and be redirected to dashboard.",
            "acceptance_criteria": [
                "Valid email and password redirect user to dashboard",
                "Dashboard displays user profile",
            ],
            "jira_description": "As a registered user I can login using email and password to access the dashboard.",
        },
        "expectedOutput": {"shouldPass": True},
    },
    {
        "id": "rf-eval-002",
        "kind": "good",
        "input": {
            "test_case": {
                "test_case_id": "TC-002",
                "title": "Invalid password shows error message on login",
                "steps": [
                    {"step_number": 1, "action": "Open login page"},
                    {"step_number": 2, "action": "Enter registered email and wrong password"},
                    {
                        "step_number": 3,
                        "action": "Click submit",
                        "expected_result": "Error message displays invalid password",
                    },
                ],
                "expected_result": "Login denied with clear error message",
                "module": "auth",
                "type": "negative",
                "priority": "high",
                "tags": ["login", "password", "error"],
            },
            "requirement_text": "Login must reject wrong password and show error message.",
            "acceptance_criteria": ["Wrong password shows invalid password error message"],
            "jira_description": "Ensure invalid password returns an error message and denies login.",
        },
        "expectedOutput": {"shouldPass": True},
    },
    {
        "id": "rf-eval-003",
        "kind": "flawed",
        "input": {
            "test_case": {
                "test_case_id": "TC-003",
                "title": "Check stuff",
                "steps": [{"step_number": 1, "action": "Do thing"}],
                "module": "payments",
                "type": "positive",
                "priority": "low",
                "tags": [],
            },
            "requirement_text": "User completes checkout with credit card and receives invoice email.",
            "acceptance_criteria": [
                "Credit card payment succeeds",
                "Invoice email sent to user",
            ],
            "jira_description": "Checkout flow must process credit card payment and send invoice email.",
        },
        "expectedOutput": {"shouldPass": False},
    },
    {
        "id": "rf-eval-004",
        "kind": "flawed",
        "input": {
            "test_case": {
                "test_case_id": "TC-004",
                "title": "Bluetooth printer calibration check",
                "steps": [
                    {"step_number": 1, "action": "Open printer settings"},
                    {"step_number": 2, "action": "Pair bluetooth scanner hardware"},
                    {"step_number": 3, "action": "Print barcode label"},
                ],
                "expected_result": "Barcode calibrated",
                "module": "auth",
                "type": "edge_case",
                "priority": "low",
                "tags": ["bluetooth", "printer", "barcode"],
            },
            "requirement_text": "User resets forgotten password using emailed verification link.",
            "acceptance_criteria": [
                "Reset email link expires after 15 minutes",
                "User sets new password",
            ],
            "jira_description": "Self-service password reset via email verification link.",
        },
        "expectedOutput": {"shouldPass": False},
    },
]
