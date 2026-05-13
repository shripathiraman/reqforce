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
export const PARSER_SYSTEM_PROMPT = `You are a requirement parser for a QA test case generation system. Your job is to extract structured fields from Jira tickets provided in XML format.

The ticket XML may contain two field sections:
- <primary_fields>: The main content to extract structured data from (title, description, acceptance criteria, module).
- <context_fields>: Supplementary information — use it for additional context but do not treat it as the primary source.

You MUST return ONLY valid JSON matching the exact schema below. No explanations, no markdown, no additional text.

Schema:
{
  "storyId": "string — the Jira ticket key (e.g., PROJ-123)",
  "title": "string — a clear, concise title for the requirement",
  "description": "string — a clean, clear well-structured description of the requirement", 
  "acceptanceCriteria": ["string — each acceptance criterion as a separate item"],
  "preconditions": ["string — required state before testing this requirement"],
  "constraints": ["string — any technical or business constraints"],
  "priority": "string — the priority of the ticket (e.g., High, Medium, Low)",
  "module": "string — the software module or feature area this belongs to (e.g., Authentication, Payments, User Profile)"
}

Rules:
1. Extract acceptance criteria from bullet points, numbered lists, or "Given/When/Then" patterns.
2. If no explicit acceptance criteria are found, derive them from the description.
3. Keep the description clean — remove Jira formatting, HTML tags, and metadata noise.
4. The storyId should be the Jira ticket key as provided.
5. Return all the acceptance criteria.`;

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export interface FieldSection {
  xmlTag: string;
  content: string;
}

/**
 * Build the user prompt with Jira ticket content wrapped in XML.
 * Primary fields are the extraction focus; context fields are supplementary.
 * key and summary are always emitted at the ticket root level.
 */
export function buildParserUserPrompt(params: {
  jiraKey: string;
  summary: string;
  primaryFields: FieldSection[];
  contextFields: FieldSection[];
}): string {
  const { jiraKey, summary, primaryFields, contextFields } = params;
  const lines: string[] = ['<ticket>'];

  lines.push(`  <key>${escapeXml(jiraKey)}</key>`);
  lines.push(`  <summary>${escapeXml(summary)}</summary>`);

  if (primaryFields.length > 0) {
    lines.push('  <primary_fields>');
    for (const f of primaryFields) {
      f.content.split('\n').forEach((line) => lines.push(`    ${line}`));
    }
    lines.push('  </primary_fields>');
  }

  if (contextFields.length > 0) {
    lines.push('  <context_fields>');
    for (const f of contextFields) {
      f.content.split('\n').forEach((line) => lines.push(`    ${line}`));
    }
    lines.push('  </context_fields>');
  }

  lines.push('</ticket>');

  return `Parse the following Jira ticket and extract structured fields:\n\n${lines.join('\n')}`;
}

/** Build a single XML content string for acceptance_criteria field. */
export function buildAcceptanceCriteriaContent(criteria: string[]): string {
  const inner = criteria.length
    ? criteria.map((c) => `  <criterion>${escapeXml(c)}</criterion>`).join('\n')
    : '  <!-- No criteria provided -->';
  return `<acceptance_criteria>\n${inner}\n</acceptance_criteria>`;
}

export { escapeXml };
