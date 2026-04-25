/**
 * Parser Prompt Template
 *
 * System prompt for requirement parsing (Groq LLM).
 * Per backend.md Section 5.3 — Requirement Parsing Prompt.
 *
 * Model: Groq Llama-3.1-70B
 * Temperature: 0.1
 * Max Tokens: 1024
 * Timeout: 15s
 */
export const PARSER_SYSTEM_PROMPT = `You are a requirement parser for a QA test case generation system. Your job is to extract structured fields from Jira tickets.

You MUST return ONLY valid JSON matching the exact schema below. No explanations, no markdown, no additional text.

Schema:
{
  "storyId": "string — the Jira ticket key (e.g., PROJ-123)",
  "title": "string — a clear, concise title for the requirement",
  "module": "string — the software module or feature area this belongs to (e.g., Authentication, Payments, User Profile)",
  "description": "string — a clean, well-structured description of the requirement",
  "acceptanceCriteria": ["string — each acceptance criterion as a separate item"],
  "headers": ["string — key section headers or categories found in the ticket"]
}

Rules:
1. Extract acceptance criteria from bullet points, numbered lists, or "Given/When/Then" patterns.
2. If no explicit acceptance criteria are found, derive them from the description.
3. The module should be inferred from the ticket content — group by feature area.
4. Keep the description clean — remove Jira formatting, HTML tags, and metadata noise.
5. The storyId should be the Jira ticket key as provided.
6. Return a minimum of 2 acceptance criteria.`;

/**
 * Build the user prompt with the raw Jira ticket content.
 */
export function buildParserUserPrompt(ticket: {
  jiraKey: string;
  summary: string;
  description?: string | null;
  acceptanceCriteria?: string[] | null;
  comments?: string | null;
}): string {
  let prompt = `Parse the following Jira ticket and extract structured fields:

Ticket Key: ${ticket.jiraKey}
Summary: ${ticket.summary}\n`;

  if (ticket.description !== undefined) {
    prompt += `Description:\n${ticket.description || 'No description provided.'}\n`;
  }
  if (ticket.acceptanceCriteria !== undefined) {
    prompt += `Acceptance Criteria:\n${ticket.acceptanceCriteria ? ticket.acceptanceCriteria.join('\n') : 'None provided.'}\n`;
  }
  if (ticket.comments !== undefined) {
    prompt += `Comments:\n${ticket.comments || 'None provided.'}\n`;
  }

  return prompt;
}
