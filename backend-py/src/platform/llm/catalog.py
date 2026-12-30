"""Providers, models and prices. Read from the providers' documentation on 2026-12-30.

https://console.groq.com/docs/models, https://developers.openai.com/api/docs/pricing and
https://aistudio.google.com/docs/pricing
"""

from __future__ import annotations

from dataclasses import dataclass, field

MILLION = 1_000_000
THINKING_TOKENS = 1024
# It cannot be told not to think, and an answer that is cut off is lost. Only what is used is paid.
SOL_THINKING_TOKENS = 8192


@dataclass(frozen=True)
class Model:
    """Prices are per million tokens."""

    input: float
    cached_input: float
    output: float
    # Tokens for thinking, on top of the longest answer that the caller allows
    thinking_tokens: int = 0
    reasoning_effort: str | None = None


@dataclass(frozen=True)
class Provider:
    label: str
    base_url: str
    models: dict[str, Model]
    max_tokens_field: str = "max_completion_tokens"
    accepts_temperature: bool = True
    # Shut down, or about to be, with the replacement
    retired: dict[str, str] = field(default_factory=dict)

    def model(self, name: str) -> Model:
        known = self.models.get(name)
        if known is not None:
            return known
        # Never record an unknown model as cheap
        dearest = max(self.models.values(), key=lambda model: model.output)
        return Model(dearest.input, dearest.input, dearest.output)


def _thinks_little(
    input_price: float, cached: float, output: float, tokens: int = THINKING_TOKENS
) -> Model:
    return Model(input_price, cached, output, tokens, "low")


def _does_not_think(input_price: float, cached: float, output: float) -> Model:
    return Model(input_price, cached, output, reasoning_effort="none")


PROVIDERS = {
    "groq": Provider(
        label="Groq",
        base_url="https://api.groq.com/openai/v1",
        models={
            "openai/gpt-oss-20b": _thinks_little(0.17, 0.17, 0.36),
            "openai/gpt-oss-120b": _thinks_little(0.33, 0.33, 0.71),
        },
        retired={
            "llama-3.1-8b-instant": "openai/gpt-oss-20b",
            "llama-3.2-3b-preview": "openai/gpt-oss-20b",
            "gemma2-9b-it": "openai/gpt-oss-20b",
            "mixtral-8x7b-32768": "openai/gpt-oss-20b",
            "llama-3.3-70b-versatile": "openai/gpt-oss-120b",
            "qwen/qwen3-32b": "openai/gpt-oss-120b",
        },
    ),
    "openai": Provider(
        label="OpenAI",
        base_url="https://api.openai.com/v1",
        models={
            "gpt-6-luna": _does_not_think(0.10, 0.01, 0.50),
            "gpt-6.2-sol": _thinks_little(2.00, 0.10, 10.00, SOL_THINKING_TOKENS),
            "gpt-5.4-mini": _does_not_think(0.75, 0.075, 4.50),
            "gpt-5.4": _does_not_think(2.50, 0.25, 15.00),
        },
        accepts_temperature=False,
        retired={"gpt-4o-mini": "gpt-6-luna", "gpt-4o": "gpt-6.2-sol"},
    ),
    "gemini": Provider(
        label="Google Gemini",
        base_url="https://generativelanguage.googleapis.com/v1beta/openai",
        models={
            "gemini-3.5-flash-lite": _thinks_little(0.30, 0.03, 2.50),
            # The prices from 2027-01-01. They are half of this until then.
            "gemini-3.6-flash": _thinks_little(1.50, 0.15, 7.50),
            "gemini-3.8-flash": _thinks_little(1.50, 0.15, 7.50),
            "gemini-3.1-pro-preview": _thinks_little(2.00, 0.20, 12.00),
        },
        max_tokens_field="max_tokens",
        retired={
            "gemini-1.5-flash": "gemini-3.5-flash-lite",
            "gemini-2.0-flash-lite": "gemini-3.5-flash-lite",
            "gemini-2.0-flash": "gemini-3.6-flash",
            "gemini-1.5-pro": "gemini-3.1-pro-preview",
        },
    ),
}


def current_model(provider: str, model: str) -> str:
    known = PROVIDERS.get(provider)
    return known.retired.get(model, model) if known else model


def cost_of(
    provider: str, model: str, input_tokens: int, output_tokens: int, cached_tokens: int = 0
) -> float:
    price = PROVIDERS[provider].model(model)
    cached = min(cached_tokens, input_tokens)
    return (
        (input_tokens - cached) * price.input
        + cached * price.cached_input
        + output_tokens * price.output
    ) / MILLION
