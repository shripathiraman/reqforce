# Audit log

Who changed what, and when. Stage 7 of the NestJS migration that Shripathi approved on 2026-12-30. The code is in `backend-py/src/audit/`. Only admins can read the log.

## What is recorded

`tracking.py` watches the database session of each signed-in request. When a row of these tables changes, it adds an entry in the same transaction. The change and its entry are saved together or not at all, and a new endpoint cannot forget it.

| Change | Entity | Action |
|---|---|---|
| Users, roles, status, personal keys | `user` | `user_create`, `user_update`, `password_changed` |
| AI settings, score limits, budget, feature flags, branding, Jira connection, polling, webhooks, monitored projects and their members, tenants | `configuration` | `config_change` |
| Quality rules and the text about their projects | `template` | `template_create`, `template_update`, `template_delete` |
| Rule set of a project | `scoring_config` | `scoring_config_update`. Before 2026-12-31 also `scoring_config_rollback`. |
| Test cases and their steps | `test_case` | `edit`, `approve`, `reject` |
| Tickets: text, status, score | `jira_ticket` | `parse`, `generate`, `regenerate`, `approve`, `reject`, `edit` |
| Exports | `export` | `export`, `delete` |
| Sign-ins, also failed ones | `user` | `login` |

- An entry has the person, their role, IP address and browser, and the changed fields before and after.
- Keys, tokens and passwords never reach the log, not even encrypted. It says only that there is a new one.
- A download from Jira is one entry, not one for each ticket.

## What is not recorded

- Changes by the worker, because no person makes them. Tickets keep their own status and reason, and AI calls are in the token usage.
- Requests that fail or are refused, except sign-ins.
- Personal chats and notifications.
- A self-registration, and a password that is changed before the first sign-in.

To record another table, add it to `RULES`. A bulk statement goes past the session, so call `record` next to it.

## Differences from NestJS

- NestJS guessed the action from the address of the request. It recorded refused requests as if they had happened, and nothing for user administration and exports, although both have an audit page.
- NestJS stored the whole answer of the API. Here an entry has only what changed.
- On the Configuration page, one card counted "integration events", which nothing ever recorded. It counts configuration changes now.
