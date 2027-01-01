# Connector Settings

Where tickets come from and what happens to them. Shripathi agreed on the design on 2026-12-31: simple enough for someone without a technical background, in as few steps as possible. The page is `/admin/jira`. The code is in `backend-py/src/pipeline/jira/` (`projects.py`) and `frontend/src/pages/admin/jira/`.

| Role | May |
|---|---|
| Admin | Everything on the page |
| Lead BA | Add, change and remove projects, check Jira now, and see the address, the frequency and the errors. Not the account or its token. |
| BA / QA, Viewer | Not open the page |

## The connection

One Jira account serves every project. The page shows the address, whether an account is saved ("Connected"), how often Jira is checked, the last check and what failed in it. Edit changes all of it in one panel. An empty token keeps the saved one. "Connected" does not mean that Jira accepts the account: the test button and the errors of the last check show that.

## A project

One panel in four parts, saved together. Arrows at the top go to the previous and the next project. A new project gets the same panel after it is picked from the list that Jira gives. A project that is not in the list can be added by its key.

1. **Which tickets?** Ticket types and Jira statuses. The choices load from Jira by themselves. Nothing ticked means all of them, and each list says how many are ticked. If Jira does not answer, the saved choices stay.
2. **What happens to them?** Process them automatically, or wait until someone clicks Process. A new project has no answer yet, so the person has to choose.
3. **Ticket fields.** Which Jira field holds the acceptance criteria. Other fields are under "More fields", which names them while it is closed: how AI uses them (main text, background, not sent) and which ReqForce field they fill in. For admins, on a saved project, "Preview what AI reads" shows the text of the ticket that changed last in Jira, with the fields as chosen on the panel. A real run reads the copy saved in ReqForce, which can be older.
4. **Skip some tickets.** Rules, listed under "Skip a ticket if any of these is true". One match is enough. A rule that is still open blocks Save, and the editor says so.

The panel also says how many people can see the project, and links to [User Management](user-management.md), where access is given. At first only admins and lead BAs see a new project.

Without field settings AI reads the description, comments, priority, labels and acceptance criteria. Choosing a field for the acceptance criteria writes that list out and adds the field.

Removing a project deletes its settings and its list of people. Its tickets and test cases stay, but the tickets are hidden until the project is added again and Jira is checked. A dialog says so first.

## API

All under `/api/v1/jira`, for admins and lead BAs unless noted.

| Endpoint | Result |
|---|---|
| `GET /connection` | Address, connected or not, frequency, last check, errors |
| `GET /people` | BA / QAs and viewers, with the projects that each may see |
| `GET /projects` | The projects with their settings. Everyone, limited to their own projects. |
| `GET /projects/available` | Projects in Jira that are not added yet |
| `GET /projects/{key}/choices` | Ticket types, statuses and fields in Jira, also for a project that is not added yet |
| `POST /projects`, `PATCH /projects/{key}`, `DELETE /projects/{key}` | What `PATCH` leaves out stays as it is. `memberIds` replaces the BA / QAs and viewers who may see the project. |
| `PUT /polling` | The frequency. Admins only. |
| `POST /projects/{key}/prompt-preview` | What AI gets for the ticket that changed last. Admins only. |

The account itself is `/settings/jira`, for admins only. Changes are in the [audit log](audit-log.md).

## Not included

- A page for [webhooks](jira-ticket-sync.md#webhooks), and connectors other than Jira.
- A setting for `pollingEnabled`. It is on for every project that is added on the page.
