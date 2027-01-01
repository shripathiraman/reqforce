# LLM calls

One service, `backend-py/src/platform/llm/`, makes every LLM call. Parsing, scoring, generation and the chatbot use it and never call a provider themselves. Part of the NestJS migration that Shripathi approved on 2026-12-30.

## A call

1. Pick the model: the one the caller names (primary provider only), else the workflow's own model, else the simple or large model of the provider.
2. Check the [budget](#budget), again before each further try.
3. Call the primary provider. After a timeout, a rate limit or a server error, wait and try again. The wait doubles each time, and doubles once more for a rate limit. If the provider says that the credit is used up, go on with step 4 at once. The number of retries is a setting of the workflow.
4. If that fails, or the provider refuses the call (for example a wrong key), do the same with the fallback provider.
5. If both fail, raise an error that says why. Never return an empty answer. When a provider refuses the request itself, the error has the provider's explanation, unless it could repeat a key or the prompt.

- Providers: OpenAI, Groq and Google Gemini. All three offer the OpenAI API, so one client serves them.
- Keys: a user's personal key first, then the key on the settings page.
- A structured call returns a validated Pydantic object. If the answer does not fit the schema, the next try tells the model what was wrong.
- An answer that was cut off at the token limit is a failure.

## Budget

| Check | Result |
|---|---|
| The user's cost today plus this call is above the daily limit: admin €5, Lead BA €2, BA / QA €1, viewer €0 | Blocked |
| This month's cost plus this call is above the monthly budget, `exhaustionBehavior` is `hard_stop` | Blocked |
| The same, `exhaustionBehavior` is `fallback_to_groq` (default) | Only Groq is used. Blocked if no Groq key is set. |

- The cost of a call is estimated before it: a token for every 4 characters, plus the longest allowed answer.
- When the month's cost passes the alert threshold, all admins get one notification.
- Days and months are in UTC.
- Admins choose the behaviour on the Budget page.

## Records

Every attempt, failed ones included, becomes a row in `token_usage` with its provider, model, tokens, time and cost. The row is saved in its own transaction, so it stays if the caller fails. Langfuse gets the prompt, the answer and the same numbers, unless logging is off for the workflow. If Langfuse is down, the call still works. A saved requirement score is added to its trace as `requirement_score_pct`; a simulated one is not. The drawer shows admins a "View Trace" link if `LANGFUSE_PUBLIC_URL` (the address a browser can open) and `LANGFUSE_PROJECT_ID` are set, as `docker-compose.yml` does for local use.

The `production` version of a prompt in Langfuse wins over the text in the code. At startup, the backend adds the prompts that Langfuse does not have, and replaces a text that an earlier release published. It never replaces a text that a person wrote.

Prices are in `platform/llm/catalog.py`, per model, read from the providers' price pages on 2026-12-30. They are in US dollars and counted as euros, as in NestJS, which overstates the cost a little. A model that is not in the list costs as much as the provider's most expensive one.

## Models

The NestJS defaults no longer exist. Groq shut down its two on 2026-08-16, and OpenAI shuts down `gpt-4o` and `gpt-4o-mini` on 2027-01-14. Settings that name a retired model are read as its replacement:

| Provider | Simple | Large |
|---|---|---|
| Groq | `openai/gpt-oss-20b` | `openai/gpt-oss-120b` |
| OpenAI | `gpt-6-luna` | `gpt-6.2-sol` |
| Google Gemini | `gemini-3.5-flash-lite` | `gemini-3.8-flash` |

These models think before they answer. Groq and Gemini are told to think little, and get 1,024 tokens for it on top of the workflow's limit. OpenAI is told not to think, except `gpt-6.2-sol`, which refuses that: it is told to think little, and gets 8,192 tokens for it. The temperature setting is not sent to OpenAI, because its documentation does not say that these models accept it.

## Testing it

The test button of a workflow on the settings page sends one short question to each provider with that workflow's model. It is a real call: it counts towards the budget and is recorded.

## Differences from NestJS

- NestJS checked no budget for structured calls, and skipped the daily limit once the monthly budget was used up.
- NestJS switched to the fallback provider when the budget ran out, even if that one cost more.
- NestJS had one price per provider.
- NestJS called the provider's health check before a call. Here the first failure has the same effect.

## Not included

- The cost ceiling per workflow, streaming, top-p and the penalties have no effect.
- Answers are not cached.
- The split of the budget between generation, chatbot and parsing is not enforced. NestJS only logged it.
- Anthropic and TestLeaf cannot be chosen, because neither backend can call them.
