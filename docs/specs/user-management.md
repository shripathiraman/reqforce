# User Management

Who can use Qyntra, and what each person can see. Shripathi asked for it on 2026-12-31: roles named after the team, projects given per person, and no buttons that do nothing. The page is `/admin/users`. The code is in `backend-py/src/identity/users/` and `frontend/src/pages/admin/users/`.

## Roles

The names changed on the screen only. The API and the database keep their codes.

| Name | Code | May | Sees |
|---|---|---|---|
| Admin | `admin` | Everything, including the Jira account, AI settings, budget and audit log | Every project |
| Lead BA | `qa_lead` | Sets up quality rules, projects and people, and decides on reviews | Every project |
| BA / QA | `qa_tester` | Works on requirements and test cases | The projects they are given |
| Viewer | `viewer` | Looks, but does not change anything | The projects they are given |

## Who manages whom

- Admins and lead BAs open the page and see everyone.
- An admin manages everyone. A lead BA manages BA / QAs and viewers, and cannot make anyone an admin or a lead BA.
- Nobody can block, remove, reset or change the role of their own account.

## The page

One list. Each line says the role, the projects and the last sign-in. Search and filters cover everyone, not only the page that is shown.

One panel for each person, for the name, the role and the projects. It also has:

- **New password**: makes a temporary password, shown once. The old one stops working. The person has to choose their own at the next sign-in.
- **Block** and **Unblock**: a blocked person is signed out and cannot sign in. Nothing is deleted. The API still has the older statuses `inactive` and `suspended`; both are shown as Blocked.
- **Remove**: the person is signed out, loses their projects and leaves the list. Their work and their audit log entries stay. Adding the same email address again brings the account back with a new password and without the old projects and AI keys.

Arrows at the top of the panel go to the previous and the next person in the list, also across its pages. A lead BA skips the people they may not change.

To add someone, enter a name, an email address, a role and the projects. The temporary password is shown once, for the admin to pass on.

## Access to projects

It is given only on this page, in one of two ways:

- **One person, several projects**: the panel of the person.
- **One project, several people**: "Give access to a project". The panel lists every BA / QA and viewer, with a search box. [Connector Settings](connector-settings.md) links to it, as `/admin/users?access={project key}`.

## API

All under `/api/v1/users`, for admins and lead BAs unless noted.

| Endpoint | Result |
|---|---|
| `GET /` | One page of people. Filters: `search`, `role`, `project`, `active` |
| `GET /export` | Everyone as CSV |
| `POST /` | Adds a person, answers with the temporary password |
| `PATCH /{id}` | Name, role, status, projects. What is left out stays as it is |
| `DELETE /{id}` | Removes a person |
| `POST /{id}/reset-password` | Answers with the new temporary password |

"Give access to a project" uses `GET /jira/people` and `PATCH /jira/projects/{key}`.

`last_signed_in_at` is set at each sign-in. Migration 0010 fills it from the audit log, so a person whose last sign-in is older than the log has no date.

## Not included

- Emails. There is no mail server, so the temporary password has to be passed on by hand.
- A limit on self-registration. "Create account" on the sign-in page gives a BA / QA account without projects.
- Importing the people of a project from Jira. Shripathi moved it to after the demo of 2027-01-11.
- Project limits outside Jira projects and tickets, see [Known traps](../architecture.md#known-traps).
