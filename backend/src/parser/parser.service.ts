import { Injectable, Logger, Inject, forwardRef } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { z } from 'zod';
import { LlmService, LlmCallOptions } from '../llm/llm.service';
import { LlmActionType } from '../llm/entities/token-usage.entity';
import { JiraService } from '../jira/jira.service';
import { JiraSyncService } from '../jira/jira-sync.service';
import { JiraTicket, JiraTicketStatus } from '../jira/entities/jira-ticket.entity';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationType } from '../notifications/entities/notification.entity';
import { ParsedRequirementDto } from './dto/parsed-requirement.dto';
import {
  PARSER_SYSTEM_PROMPT,
  buildParserUserPrompt,
} from './parser-prompt.template';

const ParsedRequirementSchema = z.object({
  storyId: z.string().min(1),
  title: z.string().min(5),
  module: z.string().min(1),
  description: z.string().min(10),
  acceptanceCriteria: z.array(z.string().min(5)).min(1),
  headers: z.array(z.string()),
});

@Injectable()
export class ParserService {
  private readonly logger = new Logger(ParserService.name);

  constructor(
    private readonly llmService: LlmService,
    @Inject(forwardRef(() => JiraService))
    private readonly jiraService: JiraService,
    @Inject(forwardRef(() => JiraSyncService))
    private readonly jiraSyncService: JiraSyncService,
    private readonly configService: ConfigService,
    @InjectRepository(JiraTicket)
    private readonly ticketRepository: Repository<JiraTicket>,
    private readonly notificationsService: NotificationsService,
  ) {}

  async parseTicket(
    ticket: JiraTicket,
    userId: string,
    userRole: string,
  ): Promise<ParsedRequirementDto> {
    this.logger.log(`Parsing ticket: ${ticket.jiraKey}`);

    const MAX_RETRIES = this.configService.get<number>('parser.maxRetries', 3);
    const RETRY_DELAY_MS = this.configService.get<number>('parser.retryDelayMs', 2000);

    // Set PARSING status before calling LLM
    await this.ticketRepository.update(ticket.id, {
      status: JiraTicketStatus.PARSING,
    });

    const projectKey = ticket.jiraKey.split('-')[0];
    const config = ticket.projectId ? await this.jiraSyncService.getProjectSyncConfig(projectKey) : null;
    const fieldsToExtract = config?.fieldsToExtract || [];
    
    // If fieldsToExtract is empty, fallback to full extraction or empty extraction?
    // Based on prompt "Explain that only checked fields are sent to the LLM".
    // If empty array, maybe we send nothing or just summary. Let's filter out if it's explicitly set.
    const shouldExtract = (field: string) => fieldsToExtract.length === 0 || fieldsToExtract.includes(field);

    const userPrompt = buildParserUserPrompt({
      jiraKey: ticket.jiraKey,
      summary: ticket.summary,
      description: shouldExtract('description') ? ticket.description : undefined,
      acceptanceCriteria: shouldExtract('acceptanceCriteria') ? ticket.acceptanceCriteria : undefined,
      comments: shouldExtract('comments') ? ticket.customFields?.comments : undefined,
    });

    const callOptions: LlmCallOptions = {
      userId,
      userRole,
      actionType: LlmActionType.PARSING,
      relatedEntityType: undefined,
      relatedEntityId: ticket.id,
    };

    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
      try {
        const result = await this.llmService.generateStructured(
          userPrompt,
          ParsedRequirementSchema,
          {
            maxTokens: this.configService.get<number>('llm.requirementParsing.maxTokens',
              this.configService.get<number>('llm.parsing.maxTokens', 1024)),
            temperature: this.configService.get<number>('llm.requirementParsing.temperature',
              this.configService.get<number>('llm.parsing.temperature', 0.1)),
            responseFormat: 'json',
            systemPrompt: PARSER_SYSTEM_PROMPT,
            timeoutMs: this.configService.get<number>('llm.requirementParsing.timeoutMs',
              this.configService.get<number>('llm.parsing.timeoutMs', 15000)),
          },
          callOptions,
          'simple',
        );

        // On success: updateParsedFields sets SCORING and triggers scoreTicket
        await this.jiraService.updateParsedFields(ticket.id, result.data as any, userId, userRole);

        this.logger.log({
          message: `Ticket parsed: ${ticket.jiraKey}`,
          module: result.data.module,
          acceptanceCriteria: result.data.acceptanceCriteria.length,
          tokensUsed: result.usage.inputTokens + result.usage.outputTokens,
        });

        return result.data;
      } catch (error: any) {
        if (attempt === MAX_RETRIES) {
          await this.ticketRepository.update(ticket.id, {
            status: JiraTicketStatus.NEEDS_FIX,
            lastError: error.message,
            parseRetryCount: attempt,
          });
          await this.notificationsService.send(
            userId,
            NotificationType.PARSING_FAILED,
            `[${ticket.jiraKey}] Parsing Failed`,
            `Failed to parse ticket after ${MAX_RETRIES} attempts: ${error.message}`,
            { ticketId: ticket.id, ticketKey: ticket.jiraKey },
          );
          this.logger.error(`Parsing exhausted retries for ${ticket.jiraKey}: ${error.message}`);
          throw error;
        }
        await this.ticketRepository.update(ticket.id, { parseRetryCount: attempt });
        this.logger.warn(`Parse attempt ${attempt}/${MAX_RETRIES} failed for ${ticket.jiraKey}: ${error.message}`);
        await new Promise(r => setTimeout(r, RETRY_DELAY_MS * attempt));
      }
    }

    // Unreachable — TypeScript needs a return
    throw new Error('Parse loop exited unexpectedly');
  }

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

  async enqueueParseForTickets(
    ticketIds: string[],
    userId: string,
    userRole: string,
  ): Promise<void> {
    for (const ticketId of ticketIds) {
      setImmediate(async () => {
        try {
          const ticket = await this.jiraService.getTicketById(ticketId);
          await this.parseTicket(ticket, userId, userRole);
        } catch (err: any) {
          this.logger.warn(`Background parse failed for ${ticketId}: ${err.message}`);
        }
      });
    }
  }
}
