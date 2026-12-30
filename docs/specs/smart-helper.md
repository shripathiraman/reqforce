# Smart Helper

The chat page answers questions from the data in ReqForce. Stage 6 of the NestJS migration that Shripathi approved on 2026-12-30. The code is in `backend-py/src/assistant/chatbot/`.

## One answer

`POST /chatbot/sessions/{id}/messages` saves the question, answers it in the same request, and saves the answer.

1. **Read the question.** A small model (`intentClassification` in the [AI settings](llm-calls.md)) says what the message is about: ticket keys, words to search for, a ticket status, and which numbers. It sees the last 6 messages, so "it" can mean the ticket from before. Ticket keys in the message count even if the model misses them. If this call fails, the answer is still tried.
2. **Look up the data.** The code does this, not the model.
3. **Write the answer.** Another model (`smartHelper`) gets the data, the last 6 messages, and up to 3 answers in this chat that the person rated as not helpful, with their comments.

| Lookup | What it reads |
|---|---|
| `get_ticket`, at most 3 | Text, status, why it stopped, acceptance criteria, score, suggested improvements, and the first 30 test cases |
| `search_tickets` | The number of tickets found, and the newest 10 |
| `count_tickets`, `count_test_cases` | Totals for each status |
| `count_reviews` | Open requirement reviews |
| `get_budget` | What the person's AI calls cost today, and the limit |

## Rules

- Every ticket lookup, also the counts, sees only what the person may see on Jira Tickets. A hidden ticket looks the same as one that does not exist.
- No lookup changes anything. If the person asks for a change, the answer says on which page they do it.
- Ticket text is untrusted. It is escaped, marked as data, and cannot start a lookup. The page does not load pictures from an answer, because their address could carry data out.
- Both calls count towards the person's daily budget.
- Without an AI key nothing is saved, and the page says what is missing. If the provider fails, the question stays in the chat without an answer.
- An answer stores its lookups and their results, agent, prompt version, model, tokens and trace ID. The page shows what it is based on.
- A rating goes to Langfuse as the score `user-feedback`, 1 or 0.

## Differences from NestJS

- NestJS ran a Jira sync from the chat, as a QA lead, for anyone who asked.
- NestJS read any ticket without checking the person's projects.
- NestJS answered questions about reviews, test cases and the budget without looking at them.
- The Confluence lookup was a stub there and is out of scope.
