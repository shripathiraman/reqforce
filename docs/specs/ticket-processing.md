# Ticket processing

Read a downloaded ticket with AI, score it, and decide what happens to it. Stage 3 of the NestJS migration that Shripathi approved on 2026-12-30. The code is in `backend-py/src/pipeline/`.

## When it starts

| Trigger | Tickets |
|---|---|
| Sync All, sync of one project, polling | Every waiting ticket of a project that has automatic processing on (`syncMode: auto`), see [Connector Settings](connector-settings.md) |
| "Process" on the Requirements page | The chosen tickets, in any status except `generating`. Earlier results are cleared. |
| Reprocess | One ticket that is `generated` or `needs_fix` |

A ticket waits when it is `ready_for_parsing`, or when it has been `parsing` or `scoring` for more than an hour, which means that its job was lost.

The API sends one job per ticket to the Celery worker. If the queue cannot be reached, the API says so. AI calls count towards the daily limit of the person who started the job. For polling, that is the person who added the project, or an active admin if that person has left.

## One job

1. **Skip** the ticket if its Jira status is not a trigger status, or a skip condition of the project matches. It becomes `skipped`, with the reason.
2. **Parse.** The model gets the fields that the project's field mapping allows, and returns title, description, acceptance criteria, preconditions, constraints, module and priority. It only copies what the ticket states: a ticket without acceptance criteria gets none, and misses those checks. A new start reads the criteria from Jira again, but keeps what a person wrote or removed. Status `parsing`.
3. **Score.** The [quality rules](quality-rules.md) give 0 to 9. The model may correct that, see [Score](#score). Status `scoring`.
4. **Route** to `generation_queued`, `review_required` or `rejected`.

- Two jobs never work on the same ticket at once. A job that arrives twice does nothing the second time.
- If the ticket changes in Jira, is cancelled, or is restarted while the model answers, the answer is dropped.
- A failed step is tried 3 times, 30 and 60 seconds apart. Then the ticket becomes `needs_fix` with the reason, and the person is notified.
- A rate limit of the AI provider is not a failed try. The job tries again every 5 minutes for a day, and the ticket says so.
- Without an AI key or budget, the ticket waits. It is not marked as failed. The next sync reads it again. If it was read but not scored yet, that happens in the first sync after an hour.

## Ticket lifecycle

| Status | Next | When |
|---|---|---|
| `ready_for_parsing` | `parsing` | The job starts |
| `parsing` | `scoring` | Fields extracted |
| | `skipped`, `needs_fix` | See [One job](#one-job) |
| `scoring` | `generation_queued`, `review_required`, `rejected` | See [Score](#score) |
| | `needs_fix` | 3 attempts failed |
| `review_required` | `generation_queued`, `rejected` | [A person decides](requirement-review.md) |
| `generation_queued` | `generating` | [Test case generation](test-generation.md) starts |
| `generating` | `generated` | Test cases saved |
| | `generation_queued` | The job waits for its next try |
| | `needs_fix` | 3 attempts failed |

Actions by a person. In any other status the API refuses them:

| Action | Allowed from | Result |
|---|---|---|
| Review | `review_required` | `generation_queued` or `rejected`. After a request for changes, the status stays. |
| Cancel | Every status from `ready_for_parsing` to `generating` | `cancelled` |
| Reprocess | `generated`, `needs_fix` | Clears parsed fields, scores and errors, then starts a job |
| Requeue | `needs_fix`, when parsed fields exist | `generation_queued` |

When Jira sends a ticket again:

- **Content changed:** clear the parsed fields and scores, and go back to `ready_for_parsing`. If the ticket is `generating`, update the fields and leave the status.
- **Only other fields changed:** update them. Do not parse again.
- **Nothing changed:** skip it.

## Score

The [quality rules](quality-rules.md) decide the checks and the score limits. The AI settings decide the rest.

- Checks: those of the company standard and of the project's rule set.
- The requirement is the ticket's title, description and acceptance criteria as they are now, with edits. The parser adds the constraints and preconditions. Review and test generation use the same text.
- Each check counts the same: `rules = round(9 × checks met / checks)`. The result lists each check, with whether the ticket meets it.
- Prompt: the scoring prompt, from Langfuse, followed by the text [about the projects](quality-rules.md#rules) of the rule set, from the database. The company standard adds none.
- The checks only count. The model judges the quality, such as whether a tester can say pass or fail for each criterion, and returns an adjustment from -3 to +1. It also proposes a better story.
- The model is told every check: met or missed, must-have or not, and what the check looks for, missed must-haves first. It is asked to meet the missed checks in its story, keep the met ones, and put "[to confirm]" after any fact that it had to assume. Nothing verifies that the story passes; a re-score shows it.
- A simulation scores the draft in the box. If the draft has a line "Acceptance Criteria:" or "Constraints:", as the proposed story does, the items under it stand in for the ticket's own. Otherwise the ticket's own count. Nothing is saved.
- `score = round(rules + adjustment / 2)`, kept within 0 to 9. Half rounds in the direction of the adjustment, so that -1 counts. The improvement strategy follows from this score.
- If the model's confidence is below the limit, its adjustment is ignored and a person must decide. The same happens if no provider answers in the expected format. The limit is 70% by default, under LLM Orchestration, Workflow Tuning, Requirement Scoring.

| First that applies | Status |
|---|---|
| A must-have is missed, or low confidence | `review_required` |
| The [limits](quality-rules.md#score): ready, in between, rejected | `generation_queued`, `review_required`, `rejected` |

Scoring many tickets at once uses the worker, with the same 3 tries. If all fail, the old score stays and the ticket shows the reason.

Scoring by a click uses the same steps and answers directly. It moves the ticket only if it was parsed and its test cases are not being generated yet. Without an AI key it gives the score of the rules alone, and moves nothing.

## Agents

| | Requirement parser | Requirement scorer |
|---|---|---|
| ID and version | `requirement-parser` 2 | `requirement-scorer` 2 |
| Output | `ParsedRequirement` | `ScoreReview` |
| Tools and permissions | None | None |
| Model, timeout, retries | Workflow `requirementParsing` in the AI settings | Workflow `requirementScoring`. |
| Approval | None needed: it changes only ReqForce's copy | A person decides on `review_required` |
| Evaluation | Answers that do not fit the schema, in `token_usage` and Langfuse | Its confidence, and how often people overrule it |

The ticket text is untrusted. Both prompts tell the model so, and the model's answer can only fill the fields above.

Each result is stored with its Jira key and version, the rules and prompt used, provider, model, job ID, trace ID and time (`provenance`). The score of the rules and the adjustment of the model are stored separately.

Every score that is saved is also kept in `requirement_scores`, with the result, the checks that applied, the text about the projects of the rule set, and what the ticket said. `GET /api/v1/requirement-scoring/{ticketId}/history` returns them, the latest first, to whoever can see the ticket. A preview or a simulation is not kept, and neither are scores from before this table. The history goes when its ticket is deleted. No page shows it yet.

A score is out of date when the checks, the text about the projects, or the ticket's title, description, criteria or constraints differ from what the last score was based on. The ticket drawer then says so and offers to score again. Nothing is scored again by itself. Scores from before the history are never marked.

The drawer shows how a score was made: the rule set, the score of the checks, the adjustment of the AI and its reason, the limits of today, and what each missed check needs, such as `"audit" in the acceptance criteria`. A score from before 2027-01 has neither the rule set nor what a check needs.

## Differences from NestJS

- NestJS gave each rule a number of points. Here every check counts the same.
- NestJS always scored with no constraints. Here the parsed constraints count.
- NestJS scored the description as raw JSON when it came from Jira. Here the rules see its text.
- NestJS let the model derive missing acceptance criteria, which then counted. Here they stay missing.
- NestJS limited the adjustment to one point, and rounded -1 away at equal weights.
- NestJS replaced the scoring prompt with the template's, even with an empty one. Here the rule set adds to it.
- NestJS kept the failed step's error only for the last try, and could process one ticket twice at the same time.
- NestJS let each project change the limits, the weights, the model and the prompt. Here they are the same for all.
