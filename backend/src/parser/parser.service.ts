import { Injectable, Logger, Inject, forwardRef } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { z } from 'zod';
import { LlmService, LlmCallOptions } from '../llm/llm.service';
import { LlmActionType } from '../llm/entities/token-usage.entity';
import { JiraService } from '../jira/jira.service';
import { JiraTicket } from '../jira/entities/jira-ticket.entity';
import { ParsedRequirementDto } from './dto/parsed-requirement.dto';
import {
  PARSER_SYSTEM_PROMPT,
  buildParserUserPrompt,
} from './parser-prompt.template';

/**
 * Zod schema for validating parsed requirement output.
 */
const ParsedRequirementSchema = z.object({
  storyId: z.string().min(1),
  title: z.string().min(5),
  module: z.string().min(1),
  description: z.string().min(10),
  acceptanceCriteria: z.array(z.string().min(5)).min(1),
  headers: z.array(z.string()),
});

/**
 * Parser Service
 *
 * Extracts structured fields from Jira tickets using Groq LLM
 * (per backend.md Section 4.1 Step 4, Section 5.3).
 *
 * Flow:
 *   1. Receives raw Jira ticket (summary + description)
 *   2. Sends to Groq Llama-3.1-70B via LlmService
 *   3. Validates output against Zod schema
 *   4. Stores parsed fields in jira_tickets table
 *   5. Updates ticket status to "ready_for_generation"
 */
@Injectable()
export class ParserService {
  private readonly logger = new Logger(ParserService.name);

  constructor(
    private readonly llmService: LlmService,
    @Inject(forwardRef(() => JiraService))
    private readonly jiraService: JiraService,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Parse a single ticket's content using Groq LLM.
   */
  async parseTicket(
    ticket: JiraTicket,
    userId: string,
    userRole: string,
  ): Promise<ParsedRequirementDto> {
    this.logger.log(`Parsing ticket: ${ticket.jiraKey}`);

    const userPrompt = buildParserUserPrompt({
      jiraKey: ticket.jiraKey,
      summary: ticket.summary,
      description: ticket.description,
    });

    const callOptions: LlmCallOptions = {
      userId,
      userRole,
      actionType: LlmActionType.PARSING,
      relatedEntityType: undefined,
      relatedEntityId: ticket.id,
    };

    const result = await this.llmService.generateStructured(
      userPrompt,
      ParsedRequirementSchema,
      {
        maxTokens: this.configService.get<number>('llm.parsing.maxTokens', 1024),
        temperature: this.configService.get<number>('llm.parsing.temperature', 0.1),
        responseFormat: 'json',
        systemPrompt: PARSER_SYSTEM_PROMPT,
        timeoutMs: this.configService.get<number>('llm.parsing.timeoutMs', 15000),
      },
      callOptions,
      'simple',
    );

    // Update ticket with parsed fields
    await this.jiraService.updateParsedFields(ticket.id, result.data as any);

    this.logger.log({
      message: `Ticket parsed successfully: ${ticket.jiraKey}`,
      module: result.data.module,
      acceptanceCriteria: result.data.acceptanceCriteria.length,
      tokensUsed: result.usage.inputTokens + result.usage.outputTokens,
    });

    return result.data;
  }

  /**
   * Parse multiple tickets in sequence.
   * Returns results for each ticket (success or error).
   */
  async parseTickets(
    tickets: JiraTicket[],
    userId: string,
    userRole: string,
  ): Promise<{
    successful: { ticketKey: string; parsed: ParsedRequirementDto }[];
    failed: { ticketKey: string; error: string }[];
  }> {
    const successful: { ticketKey: string; parsed: ParsedRequirementDto }[] = [];
    const failed: { ticketKey: string; error: string }[] = [];

    for (const ticket of tickets) {
      try {
        const parsed = await this.parseTicket(ticket, userId, userRole);
        successful.push({ ticketKey: ticket.jiraKey, parsed });
      } catch (error: any) {
        this.logger.error(`Failed to parse ticket ${ticket.jiraKey}: ${error.message}`);
        failed.push({ ticketKey: ticket.jiraKey, error: error.message });
      }
    }

    this.logger.log({
      message: 'Batch parsing complete',
      total: tickets.length,
      successful: successful.length,
      failed: failed.length,
    });

    return { successful, failed };
  }
}
