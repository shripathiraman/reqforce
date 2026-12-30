# Requirement review

A person decides on a ticket that the score alone cannot settle. Stage 5 of the NestJS migration that Shripathi approved on 2026-12-30. The code is in `backend-py/src/workspace/hitl/`.

## A review

When [ticket processing](ticket-processing.md) moves a ticket to `review_required`, it creates a review:

- **Reviewer:** the active QA lead of the tenant with the fewest open reviews. Without a QA lead, the admin who started the job, or else another admin.
- **Deadline:** 24 hours (`hitl_review_expiry_hours`).
- **Snapshot:** the requirement as it was scored, the score, the reason why a person is needed, and the suggested improvements.
- The reviewer is notified, and so is the person who started the job. After scoring by a click only the reviewer is, because the person who clicked sees the result at once.

A ticket has at most one open review. If the ticket is scored again and still needs a person, the open review gets the new score and keeps its reviewer and deadline.

## The decision

A QA lead or an admin decides, on the ticket (`POST /jira/tickets/{id}/review`) or in the Review Queue (`POST /hitl/tasks/{id}/decide`). Both do the same. It need not be the reviewer.

| Decision | Ticket | Then |
|---|---|---|
| `approved` | `generation_queued` | [Test generation](test-generation.md) starts, on the budget of the person who approved |
| `rejected` | `rejected` | |
| `requested_changes`, with a reason | stays `review_required` and shows the reason | The person who started the job is notified. A change of the text in Jira starts the ticket again. |

- The API refuses a decision when the ticket no longer waits for one, so of two decisions at the same time only the first counts.
- Each decision is written to the audit log with the person, the reason and the status before and after.
- A ticket without an open review can still be decided on the ticket. The decision is recorded in the same way.
- No other request can change a ticket's status past a review.

## The end without a decision

A review becomes `expired`:

- every hour, if its deadline has passed. The reviewer is notified. The ticket still waits, and a lead can decide on the ticket.
- at once, if the ticket was cancelled, started again, changed in Jira, or got a score that needs no person.

## Differences from NestJS

- NestJS chose a random QA lead, and gave the review to the person who started the job if there was none, even if that person could not decide.
- NestJS kept a second record of each ticket's progress, the workflow state. Here the ticket's own status is the only one. The old endpoints under `/requirements/workflow` started nothing and are gone. The table stays, because the legacy backend uses it.
- After "request changes", NestJS left the review closed and the workflow waiting, with no way to go on.
- A tester could change a ticket's status directly, and so skip the review.
