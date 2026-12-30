# Test case generation

Write test cases for a scored ticket with AI. Stage 4 of the NestJS migration that Shripathi approved on 2026-12-30. The code is in `backend-py/src/pipeline/generator/`.

## When it starts

| Trigger | Result |
|---|---|
| Scoring sends a ticket to `generation_queued` | A full set of test cases |
| A person approves a ticket in review, or requeues it | A full set |
| "Auto-Generate" on the Requirements page | A full set, or only the chosen test types |
| "Regenerate" on a test case | One replacement for it |
| `POST /coverage/generate-missing` | Test cases for what the ticket's existing ones do not cover |
| Sync of a project with automatic processing | Tickets that have waited or worked for more than an hour, because their job was lost |

- A ticket must be parsed, and be `generation_queued`, `generated`, `needs_fix`, `cancelled` or `ready_for_generation`. A ticket in review needs a person's decision first.
- A ticket has at most one open job. Asking again returns that job.
- Testers and viewers see and start only jobs of the Jira projects that they are assigned to.

## One job

1. The ticket becomes `generating` and the job `processing`.
2. The model gets the parsed requirement and returns test cases. Each names the acceptance criteria that it covers, by number.
3. ReqForce checks the answer against the schema, counts the types and finds the criteria that no test case covers.
4. The test cases are saved as `pending_review`, and the person who started the job is notified. The ticket becomes `generated`.

- **Older test cases are archived, never deleted.** Approved ones stay as they are.
- A failed job is tried 3 times, 30 and 60 seconds apart. Then the job is `failed` and the ticket `needs_fix`, both with the reason. "Retry" gives it 3 more tries.
- A rate limit of the AI provider is not a failed try, see [ticket processing](ticket-processing.md#one-job).
- Without an AI key or budget, the job stays `queued` with the reason on the ticket. It tries again after an hour in a project with automatic processing, or when someone asks for the test cases again.
- Cancelling a job cancels its ticket, and the other way round. An answer that arrives later is dropped.

## Agent

| | Test case generator |
|---|---|
| ID and version | `test-case-generator` 1 |
| Output | `GenerationOutput` |
| Tools and permissions | None |
| Model, timeout, retries | Workflow `testCaseGeneration` in the AI settings |
| Approval | A person approves each test case |
| Evaluation | Criteria without a test case, the share of approved test cases, and [evaluation](../legacy-behaviour.md#evaluation) |

The job's `progress` holds the stage, counts, tokens, cost, covered criteria and `provenance`.

## Differences from NestJS

- NestJS deleted a ticket's test cases, approved ones included, before it saved new ones.
- NestJS trusted the model's own counts and its list of covered criteria.
- NestJS archived the test case on "Regenerate" but started nothing.
- NestJS let a tester generate for a ticket that still waited for a review.
- NestJS parsed an unparsed ticket on the way. Here the API asks to process it first.

## Not included

- Evaluation does not start by itself after a generation.
- The `priority` option has no effect.
- Pages ask for the progress every few seconds. Nothing is pushed over Socket.IO.
