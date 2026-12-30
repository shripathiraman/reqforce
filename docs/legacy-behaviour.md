# Legacy behaviour to match

The rules that the NestJS backend implements and `backend-py/` does not yet. Use them as expected values for parity tests. Delete this file together with `backend/`.

Read from the code on 2026-12-29. If this file and `backend/src/` disagree, the code is right. Paths below are relative to `backend/src/modules/`.

Ported: [ticket processing](specs/ticket-processing.md) and [test case generation](specs/test-generation.md).

## Evaluation

`backend-py` already has the same five metrics and pass marks: correctness 0.6, faithfulness 0.7, completeness 0.5, relevancy 0.6, structural quality 0.5. A test case passes only if every metric passes. NestJS also started an evaluation after each generation.

## Out of scope

- PDF export, the forgotten-password email and the Confluence lookup. The last two never worked in NestJS either.

## References to `backend.md`

Comments in `backend/` cite sections of `backend.md`, the original design. It was removed because the code had moved on. To read it: `git show 60bdd8a:md/backend.md`.
