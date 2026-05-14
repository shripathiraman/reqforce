/**
 * Parsed Requirement DTO
 *
 * Structure extracted from Jira tickets by the parser (Groq LLM).
 * Per backend.md Section 5.3 — matches the parsing prompt schema.
 */
export interface ParsedRequirementDto {
  storyId: string;
  title: string;
  module: string;
  description: string;
  acceptanceCriteria: string[];
  preconditions: string[];
  constraints: string[];
  priority: string;
  headers?: string[];
}
