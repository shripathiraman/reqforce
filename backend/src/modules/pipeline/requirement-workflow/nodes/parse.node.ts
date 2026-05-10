import { Injectable, Logger } from '@nestjs/common';
import { LlmService } from '../../../platform/llm/llm.service';
import { LlmActionType, RelatedEntityType } from '../../../platform/llm/entities/token-usage.entity';
import { LangfuseService } from '../../../../infrastructure/langfuse/langfuse.service';
import type { RequirementState, ParsedRequirement } from '../requirement-state.interface';

const PARSE_SYSTEM_PROMPT = `You are a QA analyst parsing Jira requirements into structured format.
Extract and standardize the requirement fields.
Respond ONLY with valid JSON, no markdown, no code blocks.`;

const PARSE_USER_PROMPT = (raw: RequirementState['rawRequirement']) => `
Parse this Jira requirement into structured fields:

Title: "${raw?.summary}"
Description: "${raw?.description}"
Acceptance Criteria:
${raw?.acceptanceCriteria?.map((ac, i) => `${i + 1}. ${ac}`).join('\n')}

Respond with this exact JSON:
{
  "title": "concise title",
  "description": "clear business value statement",
  "acceptanceCriteria": ["AC 1", "AC 2"],
  "preconditions": ["precondition 1"],
  "constraints": ["constraint 1"],
  "priority": "${raw?.priority ?? 'Medium'}",
  "module": "${raw?.module ?? 'General'}",
  "issueType": "${raw?.issueType ?? 'Story'}"
}`;

@Injectable()
export class ParseNode {
  private readonly logger = new Logger(ParseNode.name);

  constructor(
    private readonly llmService: LlmService,
    private readonly langfuse: LangfuseService,
  ) {}

  async execute(state: RequirementState): Promise<Partial<RequirementState>> {
    if (!state.rawRequirement) {
      return {
        errors: [...state.errors, 'ParseNode: rawRequirement is missing'],
        nextAction: 'reject',
      };
    }

    const spanId = this.langfuse.span({
      name: 'parse_node',
      traceId: state.langfuseTraceId ?? 'no-trace',
      input: { jiraTicketId: state.jiraTicketId },
    });

    try {
      const prompt = PARSE_USER_PROMPT(state.rawRequirement);

      const response = await this.llmService.generate(
        prompt,
        { systemPrompt: PARSE_SYSTEM_PROMPT, maxTokens: 1000, temperature: 0.1 },
        {
          userId: state.userId,
          userRole: state.userRole,
          actionType: LlmActionType.PARSING,
          relatedEntityType: RelatedEntityType.TICKET,
          relatedEntityId: state.jiraTicketId,
        },
        'simple',
      );

      // Track the LLM call in Langfuse
      this.langfuse.generation({
        name: 'parse_requirement',
        traceId: state.langfuseTraceId ?? 'no-trace',
        model: response.model,
        input: prompt,
        output: response.content,
        usage: { input: response.usage.inputTokens, output: response.usage.outputTokens },
      });

      let parsed: ParsedRequirement;
      try {
        let json = response.content.trim();
        if (json.startsWith('```json')) json = json.slice(7);
        if (json.startsWith('```')) json = json.slice(3);
        if (json.endsWith('```')) json = json.slice(0, -3);
        parsed = JSON.parse(json.trim());
      } catch {
        // Fallback to raw content if JSON parse fails
        parsed = {
          title: state.rawRequirement.summary,
          description: state.rawRequirement.description ?? '',
          acceptanceCriteria: state.rawRequirement.acceptanceCriteria ?? [],
          preconditions: [],
          constraints: [],
          priority: state.rawRequirement.priority ?? 'Medium',
          module: state.rawRequirement.module ?? 'General',
          issueType: state.rawRequirement.issueType ?? 'Story',
          rawJiraKey: undefined,
        };
      }

      this.logger.log(`Parse complete: ${state.jiraTicketId}`);
      return { extractedFields: parsed };
    } catch (err: any) {
      this.logger.error(`Parse node failed: ${err.message}`);
      this.langfuse.endSpan(spanId, { level: 'ERROR', statusMessage: err.message });
      // Soft fallback — use raw data rather than blocking the pipeline
      return {
        extractedFields: {
          title: state.rawRequirement.summary,
          description: state.rawRequirement.description ?? '',
          acceptanceCriteria: state.rawRequirement.acceptanceCriteria ?? [],
        },
        errors: [...state.errors, `Parse LLM failed (using raw): ${err.message}`],
      };
    } finally {
      this.langfuse.endSpan(spanId);
    }
  }
}
