# Legacy behaviour to match

The rules that the NestJS backend implements and `backend-py/` does not yet. Use them as expected values for parity tests. Delete this file together with `backend/`.

Read from the code on 2026-12-29. If this file and `backend/src/` disagree, the code is right. Paths below are relative to `backend/src/modules/`.

Parsing, scoring, routing and the ticket statuses are ported. See [ticket processing](specs/ticket-processing.md).

## Generation

Source: `pipeline/generator/`

- `generation_queued` becomes `generating` when a worker takes the job, then `generated` when the test cases are saved, or `needs_fix` after 3 failed attempts.
- One job per ticket, one at a time, 3 attempts with exponential backoff from 1 second.
- The budget is checked before the LLM call.
- Automatic generation asks for positive, negative, boundary and edge-case tests.
- The LLM's output is validated against `schemas/test-case.schema.ts` before it is saved.

## Evaluation

`backend-py` already has the same five metrics and pass marks: correctness 0.6, faithfulness 0.7, completeness 0.5, relevancy 0.6, structural quality 0.5. A test case passes only if every metric passes.

## Human review tasks

Source: `pipeline/requirement-workflow/nodes/hitl.node.ts`, `workspace/hitl/hitl.service.ts`

A review is assigned to a person, who is notified. It expires after 24 hours: an hourly job marks overdue pending reviews `expired`.

## Not in `backend-py` at all

- Chatbot intent detection, and its Jira and Confluence adapters
- PDF and Zephyr export

## References to `backend.md`

Comments in `backend/` cite sections of `backend.md`, the original design. It was removed because the code had moved on. To read it: `git show 60bdd8a:md/backend.md`.
