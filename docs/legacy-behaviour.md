# Legacy behaviour to match

The rules that the NestJS backend implements and `backend-py/` does not yet. Use them as expected values for parity tests. Delete this file together with `backend/`.

Read from the code on 2026-12-29. If this file and `backend/src/` disagree, the code is right. Paths below are relative to `backend/src/modules/`.

Ported: [ticket processing](specs/ticket-processing.md), [test case generation](specs/test-generation.md), [evaluation](specs/test-evaluation.md) and the [audit log](specs/audit-log.md).

## Out of scope

- PDF export, the forgotten-password email and the Confluence lookup. The last two never worked in NestJS either.
- `GET /metrics` for Prometheus. Nothing in this repository reads it, and it was open to everyone.
- `POST /requirements/hitl/{id}/decide`. The web app decides at `/hitl/tasks/{id}/decide`, see [requirement review](specs/requirement-review.md).
- Automatic approval and rejection of test cases by their score, see [evaluation](specs/test-evaluation.md#differences-from-nestjs).
- The cache for AI answers. It was off by default, and a new try or "Regenerate" would have got the old answer again.

## References to `backend.md`

Comments in `backend/` cite sections of `backend.md`, the original design. It was removed because the code had moved on. To read it: `git show 60bdd8a:md/backend.md`.
