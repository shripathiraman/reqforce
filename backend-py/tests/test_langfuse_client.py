from __future__ import annotations

import pytest

from src.langfuse_client import (
    _is_placeholder,
    parse_prompt_overrides,
    sign_trace_id,
    verify_trace_id,
)


def test_placeholder_detection() -> None:
    assert _is_placeholder("") is True
    assert _is_placeholder("pk-lf-...") is True
    assert _is_placeholder("sk-lf-your-key-here") is True
    assert _is_placeholder("lf-pk-reqforge-local-0000000001") is False


def test_hmac_trace_signing() -> None:
    sig = sign_trace_id("trace-123")
    assert verify_trace_id("trace-123", sig) is True
    assert verify_trace_id("trace-999", sig) is False
    assert verify_trace_id("trace-123", "bad-sig") is False


def test_parse_prompt_overrides() -> None:
    parsed = parse_prompt_overrides("chatbot_system=candidate,requirement_parser_system@4")
    assert parsed == {
        "chatbot_system": {"label": "candidate"},
        "requirement_parser_system": {"version": 4},
    }
    with pytest.raises(ValueError):
        parse_prompt_overrides("invalid format!")
