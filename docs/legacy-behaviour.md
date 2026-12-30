# Legacy behaviour to match

The rules that the NestJS backend implements and `backend-py/` does not yet. Use them as expected values for parity tests. Delete this file together with `backend/`.

Read from the code on 2026-12-29. If this file and `backend/src/` disagree, the code is right. Paths below are relative to `backend/src/modules/`.

## Ticket lifecycle

Source: `pipeline/jira/jira.service.ts`, `pipeline/jira/jira-dedup.service.ts`

| Status | Next | When |
|---|---|---|
| `ready_for_parsing` | `parsing` | Parsing starts |
| `parsing` | `scoring` | Fields extracted |
| | `skipped` | The Jira status is not a trigger status, or a skip condition matches |
| | `needs_fix` | 3 attempts failed |
| `scoring` | `generation_queued`, `review_required`, `rejected` | See [routing](#routing) |
| | `needs_fix` | 3 attempts failed |
| `review_required` | `generation_queued`, `rejected` | A person decides |
| `generation_queued` | `generating` | A worker takes the job |
| `generating` | `generated` | Test cases saved |
| | `needs_fix` | 3 attempts failed |

Actions by a person, each refused in any other status:

| Action | Allowed from | Result |
|---|---|---|
| Review | `review_required` | `generation_queued` or `rejected` |
| Cancel | Every status from `ready_for_parsing` to `generating` in the table above | `cancelled` |
| Reprocess | `generated`, `needs_fix` | Clears parsed fields, scores and errors, then `ready_for_parsing` |
| Requeue | `needs_fix`, when parsed fields exist | `generation_queued` |

`backend-py` has these four actions but does not check the current status. Its approval sets `ready_for_generation`, not `generation_queued`.

When Jira sends a ticket again:

- **Content changed:** clear the parsed fields and scores, and go back to `ready_for_parsing`. If the ticket is `generating`, update the fields and leave the status.
- **Only status, priority, assignee or labels changed:** update them. Do not parse again.
- **Nothing changed:** skip it.

## Requirement scoring

Source: `pipeline/requirement-scoring/`

A score is 0 to 9. A rule engine runs first, then an LLM may adjust it.

Built-in rules, used when the project has no scoring config. `backend-py` has these, and nothing else in this section:

| Part | Points |
|---|---|
| Title | 1 if it reads "As a ..., I want ..., so that ..." |
| Business value | 0 if missing, 1 if present, 2 if measurable |
| Acceptance criteria | 0 for none, 1 for one or two, 2 for three or four, 3 for five or more |
| Constraints | 0 to 3, by how many are technical |

LLM step:

- The adjustment is limited to -1, 0 or +1.
- `score = round(rules × ruleWeight + (rules + adjustment) × llmWeight)`, kept within 0 to 9. Both weights default to 0.5.
- If the LLM's confidence is under 70 (configurable), ignore the adjustment and send the ticket to a person.
- If the LLM's reply is not valid JSON, use the rule score.

### Routing

Check in this order:

1. Low confidence: `review_required`.
2. The project has a config: above `thresholdRefinement` (7) is `generation_queued`, above `thresholdBlocker` (3) is `review_required`, the rest is `rejected`.
3. No config: 80% or more is `generation_queued`, 60% or more is `review_required`, the rest is `rejected`.

**Do not copy this defect.** `scoreTicket` always passes an empty list of constraints, so the built-in rules cannot give more than 6 of 9. Even with the LLM's +1 that is 78%, so a ticket in a project without a config is never generated automatically.

### Project configuration

Source: `workspace/templates/`

- Templates inherit from a parent. A child's rule replaces the parent's rule with the same ID.
- A project's rule overrides replace the whole merged rule set.
- A project's custom prompt wins. Otherwise the prompt is the template's base prompt plus the selected instruction tags.
- Five built-in templates are created at startup.

## Generation

Source: `pipeline/generator/`

- One job per ticket, one at a time, 3 attempts with exponential backoff from 1 second.
- The budget is checked before the LLM call.
- Automatic generation asks for positive, negative, boundary and edge-case tests.
- The LLM's output is validated against `schemas/test-case.schema.ts` before it is saved.

## Evaluation

`backend-py` already has the same five metrics and pass marks: correctness 0.6, faithfulness 0.7, completeness 0.5, relevancy 0.6, structural quality 0.5. A test case passes only if every metric passes.

## LLM budget

Source: `platform/llm/budget-manager.service.ts`

- The monthly limit defaults to €25. When it runs out, the `exhaustionBehavior` setting either blocks calls (`hard_stop`) or switches to the fallback provider (`fallback_to_groq`, the default).
- Daily limits per user: `admin` €5, `qa_lead` €2, `qa_tester` €1. Going over blocks the call.
- The split between generation (40%), chatbot (40%) and parsing (20%) only logs a warning.

## Human review tasks

Source: `pipeline/requirement-workflow/nodes/hitl.node.ts`, `workspace/hitl/hitl.service.ts`

A review is assigned to a person, who is notified. It expires after 24 hours: an hourly job marks overdue pending reviews `expired`.

## Not in `backend-py` at all

- LLM providers: OpenAI, Groq and Google, with fallback
- Chatbot intent detection, and its Jira and Confluence adapters
- PDF and Zephyr export

## References to `backend.md`

Comments in `backend/` cite sections of `backend.md`, the original design. It was removed because the code had moved on. To read it: `git show 60bdd8a:md/backend.md`.
