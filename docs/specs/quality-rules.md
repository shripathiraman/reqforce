# Quality rules

The checks that a ticket must pass before test cases are written, set once and used by many projects. Shripathi agreed on the design on 2026-12-31. It replaces the Rule Engine page. The page is `/quality-rules`, under Workspace so that every role can open it, and the code is in `backend-py/src/workspace/quality_rules/`.

## Words

| Word | Meaning |
|---|---|
| Check | One sentence that is true or false for a ticket, such as "Has at least 3 acceptance criteria" |
| Must have, nice to have | Both count for the score. A missed must-have also sends the ticket to a person. |
| Company standard | The checks that every project gets. There is one. |
| Rule set | The company standard plus extra checks, for the projects that are ticked |

## Rules

- A project uses one rule set, or the company standard alone. A project without a scoring config uses the company standard too.
- A change to the standard counts for every rule set at once. A rule set stores only its extra checks.
- A project cannot differ from its rule set. Duplicate the rule set instead. The copy has the extra checks and the AI instructions, stays linked to the standard, and has no projects.
- If a rule set is deleted, its projects go back to the company standard. The standard cannot be deleted, and has at least one check.
- Scores that exist stay as they are until a ticket is scored again.
- If two people edit the same rule set, the second save is refused and nothing is overwritten.

| Role | May |
|---|---|
| Admin, QA lead | Everything on the page. QA lead stands in for the lead BA until the roles are reworked. |
| QA tester, viewer | Look at the rules, and at the projects that they are a member of |

## Score

The checks give `round(9 × checks met / checks)`, which the AI may then correct. Points are no longer used. The limits of the project then decide the next step, as in [ticket processing](ticket-processing.md#score). A ticket that misses a must-have goes to `review_required`, whatever its score.

A check looks at the title, the description, the acceptance criteria or the constraints. It asks whether they are filled in, mention any or all of some words, or have a minimum number of entries. The two checks of the user story ("As a", "so that") accept it in the title or the description. Checks with such another condition, and older ones, keep working, and the page shows them in words.

A scored ticket shows "5 of 7 checks met", with the missed ones first.

## Preview

"Preview the effect" takes the 10 tickets that were scored last in the affected projects. It applies the checks of today and the changed ones, and shows the number of checks met and the next step for both. The AI is not asked and nothing is saved.

## API

All under `/api/v1/quality-rules`.

| Request | Does |
|---|---|
| `GET /` | The standard, the rule sets and the projects |
| `PUT /standard` | Replaces the checks of the standard |
| `POST /rule-sets`, `PUT` and `DELETE /rule-sets/{id}` | Changes a rule set together with its projects |
| `PUT /projects/{id}` | Gives one project a rule set, or the standard |
| `POST /preview` | See above |

Every change is in the audit log.

## Until Connector Settings is redesigned

- The SCORING drawer of a project can still switch single checks off. Such a project has its own copy of the checks and does not follow its rule set. Quality Rules names these projects and offers "Follow the rules", which removes the copy.
- Giving a project another rule set removes its own copy too, on both pages.
- Score limits, AI weights and the model stay in that drawer.

## Not included

- The new review workflow, and the rework of users and roles.
- An organisation with several tenants: there is one company standard for the installation, as with the templates before.
