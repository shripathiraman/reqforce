# Jira ticket sync

Download tickets from Jira into `jira_tickets`, on request and on a schedule. Requested by Shripathi on 2026-12-30: Sync All must fetch new tickets, and the polling frequency must be editable.

## Behaviour

| Trigger | Who | Tickets it asks Jira for |
|---|---|---|
| Sync All | Admin, QA lead | Every ticket of every monitored project |
| Sync of one project | Admin, QA lead | Every ticket of that project |
| Automatic polling | Worker | Tickets updated since the project's last sync. All of them if it was never synced. |

- The project's issue types and trigger statuses limit all three.
- All result pages are read.
- One failing project does not stop the others. Its error names the project and Jira's reason. A project that the service account cannot see is an error, not "0 tickets".
- A ticket is matched by its key. A new ticket starts at `ready_for_parsing`. For a known ticket, follow [the legacy rules](../legacy-behaviour.md#ticket-lifecycle) on changed content.
- Content means summary, description and the field mapped to acceptance criteria, compared with what Jira sent last time. An edit made in ReqForce stays until the ticket's content changes in Jira.
- Other fields, such as issue type and story points, are updated without parsing the ticket again.
- The result counts tickets that were added or changed.

## Polling

- Every 5, 15, 30 or 60 minutes, or off. The default is 15 minutes. Admins change it on `/admin/jira`.
- The scheduler ticks every minute and the task checks whether a poll is due, so a change needs no restart. A poll does not start while another one runs.
- The page shows when the last poll ran and what failed.

## Not included

- Starting the AI pipeline after a sync, because parsing is still a stub. `syncMode: auto` has no effect.
- Tickets deleted in Jira, or moved out of the filters, stay in ReqForce.
- After the filters or field mappings change, polling picks up older tickets only when they change. Sync All fetches them.
- "Resync selected", "Process selected" and webhooks stay stubs.
