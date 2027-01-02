# Test case evaluation

A quick score that shows how well a test case fits its ticket. Stage 7 of the NestJS migration that Shripathi approved on 2026-12-30. The code is in `backend-py/src/pipeline/evaluation/`.

## Rules

- The score compares words. No AI model is asked, so it is free and always the same for the same text. It cannot tell whether a test case is right.
- Five measures, with their pass marks: correctness 0.6, faithfulness 0.7, completeness 0.5, relevancy 0.6, structural quality 0.5. A test case passes only if every measure passes. The score is their average.
- Structural quality asks whether the test case is a scenario: 100% with a Given, a When and a Then, 70% without a Given, and 40%, which fails, if a When or a Then is missing.
- "Lite" uses the first two, "Full" all five.
- The requirement is the summary and the description of the ticket, with the acceptance criteria that the parser found, or else those from Jira.
- New test cases are evaluated in full when their generation ends. If that fails, the test cases stay, without a score.
- Admins, lead BAs and BA / QAs can evaluate again on a test case, or for a selection in the list. The scores are saved when the answer comes, there is no queue.
- **The score decides nothing.** Each test case waits for a person.

## Differences from NestJS

- NestJS approved every test case with a score of 0.8 or more and rejected those below 0.5. Its scores were the same word comparison, so a test case could be approved because it repeats the ticket. Here a person decides.
- NestJS recorded tokens and costs for calls that never took place. Here the cost is 0.
- `DEEPEVAL_ENABLED` only changed a label, so the setting is gone. So are the endpoints of the old evaluation service, `/evaluation/evaluate` and `/evaluation/evaluate/batch`, which needed no login and which nothing called.
