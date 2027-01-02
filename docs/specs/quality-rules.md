# Quality rules

The checks that a ticket must pass before test cases are written, set once and used by many projects. Shripathi agreed on the design on 2026-12-31. It replaces the Rule Engine page. The page is `/quality-rules`, under Workspace so that every role can open it, and the code is in `backend-py/src/workspace/quality_rules/`.

## Words

| Word | Meaning |
|---|---|
| Check | One sentence that is true or false for a ticket, such as "Has at least 3 acceptance criteria" |
| Must have, nice to have | Both count for the score. A missed must-have also sends the ticket to a person. |
| Company standard | The checks that every project gets. There is one. |
| Rule set | The company standard plus extra checks, for the projects that are ticked |
| About these projects | Optional text of a rule set that the AI reads when it scores their tickets |

## Rules

- A project uses one rule set, or the company standard alone. Nothing else about scoring can differ between projects.
- Admins and Lead BAs edit "About these projects" with the rule set, and everyone can read it. The company standard has none: the [scoring prompt](ticket-processing.md#score) says how to judge every ticket. The built-in rule sets come with a text about their domain only. It holds no instructions, adjustment or answer format.
- A change to the standard counts for every rule set at once. A rule set stores only its extra checks.
- A rule set cannot replace a check of the standard: the API refuses a check with the ID of a standard one, and a new standard check with an ID that a rule set uses. A rule set from before 2027-01-01 that has such a check keeps it until it is next saved, which is refused until the check is removed.
- A project cannot differ from its rule set. Duplicate the rule set instead. The copy has the extra checks and the text about its projects, stays linked to the standard, and has no projects.
- If a rule set is deleted, its projects go back to the company standard. The standard cannot be deleted, and has at least one check.
- Scores that exist stay as they are until a ticket is scored again.
- If two people edit the same rule set, the second save is refused and nothing is overwritten.

| Role | May |
|---|---|
| Admin, Lead BA | Everything on the page. |
| BA / QA, Viewer | Look at the rules, and at the projects that they are a member of |

## Editor

An open rule set has previous and next arrows that step through the list of rule sets, and ask before they discard changes. A new rule set and the company standard have none.

## Score

The checks give `round(9 × checks met / checks)`, which the AI may then correct. Points are no longer used. One pair of limits for the whole company then decides the next step. Shripathi chose this on 2026-12-31.

| Score | Default | Next step |
|---|---|---|
| At or below `rejectedUpTo` | 0 to 3 | Rejected |
| Between the two | 4 to 7 | A person reviews the ticket |
| At or above `readyFrom` | 8 to 9 | Test cases are written |

A ticket that misses a must-have goes to a person, whatever its score. `readyFrom` must be higher than `rejectedUpTo`. New limits decide where a ticket goes from the next time it is scored. The label of a score in the list, the filter and the drawer says the next step by today's limits: Ready, Needs a person or Too low. A person's later decision on the ticket shows in its status, not in this label.

A check looks at the title, the description, the acceptance criteria or the constraints. It asks whether they are filled in, mention any or all of some words, or have a minimum number of entries. The two checks of the user story ("As a", "so that") accept it in the title or the description. Checks with such another condition, and older ones, keep working, and the page shows them in words.

A word counts only from its start: "encrypt" finds "encrypted", and "min" does not find "admin". A word of up to 3 letters has to be the whole word or its plural, so "min" does not find "minor" or "minimum" either.

A scored ticket shows "5 of 7 checks met", with the missed ones first.

## Preview

"Preview the effect" takes the 10 tickets that were scored last in the affected projects. It applies the checks of today and the changed ones, and shows the number of checks met and the next step for both. The AI is not asked and nothing is saved.

## API

All under `/api/v1/quality-rules`.

| Request | Does |
|---|---|
| `GET /` | The standard, the rule sets, the projects and the score limits |
| `PUT /standard` | Replaces the checks of the standard |
| `POST /rule-sets`, `PUT` and `DELETE /rule-sets/{id}` | Changes a rule set together with its projects |
| `PUT /limits` | Changes the score limits |
| `PUT /projects/{id}` | Gives one project a rule set, or the standard |
| `POST /preview` | See above |

Every change is in the audit log.

## Settings that projects no longer have

Until 2026-12-31 a project could have its own checks, limits, AI prompt, weights, model and answer length, set in Connector Settings. Those panels and `/projects/{id}/scoring-config` are gone. Stored values stay in `project_scoring_configs`, which the legacy backend shares, but only the rule set in it counts.

## Not included

- The new review workflow, and the rework of users and roles.
- An organisation with several tenants: there is one company standard for the installation, as with the templates before.
