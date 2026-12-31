# Jira ticket sync

Download tickets from Jira into `jira_tickets`, on request and on a schedule. Requested by Shripathi on 2026-12-30: Sync All must fetch new tickets, and the polling frequency must be editable.

## Behaviour

| Trigger | Who | Tickets it asks Jira for |
|---|---|---|
| Sync All | Admin, Lead BA | Every ticket of every monitored project |
| Sync of one project | Admin, Lead BA | Every ticket of that project |
| Re-sync Selected | Admin, Lead BA | The chosen tickets, at most 100 |
| Jira webhook | Jira | The ticket that was created or changed |
| Automatic polling | Worker | Tickets updated since the project's last sync. All of them if it was never synced. |

- The project's issue types and trigger statuses limit all of them except Re-sync Selected.
- All result pages are read.
- One failing project does not stop the others. Its error names the project and Jira's reason. A project that the service account cannot see is an error, not "0 tickets".
- Re-sync Selected names the tickets that Jira did not return, because they are deleted, moved or hidden. They stay as they are in ReqForce.
- A ticket is matched by its key. A new ticket starts at `ready_for_parsing`. For a known ticket, see [ticket lifecycle](ticket-processing.md#ticket-lifecycle) for changed content.
- Content means summary, description and the field mapped to acceptance criteria, compared with what Jira sent last time. An edit made in ReqForce stays until the ticket's content changes in Jira.
- Other fields, such as issue type and story points, are updated without parsing the ticket again.
- The result counts tickets that were added or changed.

After a sync, projects with automatic processing go on to [ticket processing](ticket-processing.md).

## Polling

- Every 5, 15, 30 or 60 minutes, or off. The default is 15 minutes. Admins change it in [Connector Settings](connector-settings.md).
- The scheduler ticks every minute and the task checks whether a poll is due, so a change needs no restart. A poll does not start while another one runs.
- Connector Settings shows when the last poll ran and what failed. "Check Jira now" on that page is Sync All.

## Webhooks

Jira calls ReqForce when a ticket changes, so the ticket arrives in seconds instead of at the next poll. Webhooks add to polling and do not replace it.

An admin creates one with `POST /jira/webhooks` (`name`, and optionally `events` and `projectKey`). There is no page for it, as in NestJS. The answer contains the callback URL and the secret, which is shown only once and stored encrypted. Enter both in Jira under System > WebHooks, with the events "issue created" and "issue updated".

- Jira accepts only a public HTTPS address with a valid certificate. Set `APP_BASE_URL` to it before you create the webhook. A ReqForce on your own computer cannot receive webhooks.
- The receiver is public, because Jira cannot sign in. It refuses a request without a valid `X-Hub-Signature` (HMAC SHA-256 of the body).
- A request only names the ticket. The worker then downloads it from Jira, with up to 3 retries, and applies the project's filters. After that, the next poll or Sync All fetches it.
- Requests for other events, other projects or a webhook that is off are answered with 200 and start nothing, because Jira repeats a request that fails.
- Creating, changing and deleting a webhook is written to the audit log.

Differences from NestJS: it accepted requests without a signature, showed the secret in every answer, and saved the text of the request itself. It also notified the admin about every changed ticket. Here people are notified when processing needs them or fails. A webhook that NestJS created must be created again.

## Not included

- Tickets deleted in Jira, or moved out of the filters, stay in ReqForce.
- After the filters or fields in [Connector Settings](connector-settings.md) change, polling picks up older tickets only when they change. Sync All fetches them.
- A page for webhooks.
