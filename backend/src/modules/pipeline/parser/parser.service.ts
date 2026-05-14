import { Injectable, Logger, Inject, forwardRef } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { z } from 'zod';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { LlmService, LlmCallOptions } from '../../platform/llm/llm.service';
import { LlmActionType } from '../../platform/llm/entities/token-usage.entity';
import { SettingsService } from '../../platform/settings/settings.service';
import type { LlmConfig } from '../../../config/llm.config';
import { JiraService } from '../jira/jira.service';
import { JiraSyncService } from '../jira/jira-sync.service';
import { JiraTicket, JiraTicketStatus } from '../jira/entities/jira-ticket.entity';
import { NotificationsService } from '../../platform/notifications/notifications.service';
import { NotificationType } from '../../platform/notifications/entities/notification.entity';
import { ParsedRequirementDto } from './dto/parsed-requirement.dto';
import {
  PARSER_SYSTEM_PROMPT,
  buildParserUserPrompt,
  buildAcceptanceCriteriaContent,
  escapeXml,
  type FieldSection,
} from './parser-prompt.template';
import type { SkipCondition } from '../jira/interfaces/skip-condition.interface';
import { type FieldRole } from '../jira/interfaces/field-assignment.interface';

const ParsedRequirementSchema = z.object({
  storyId: z.string().min(1),
  title: z.string().min(5),
  module: z.string().min(1),
  description: z.string().min(10),
  acceptanceCriteria: z.array(z.string().min(5)).min(1),
  preconditions: z.array(z.string()),
  constraints: z.array(z.string()),
  priority: z.string(),
  headers: z.array(z.string()).default([]),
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
    @InjectQueue('requirement-parsing')
    private readonly parsingQueue: Queue,
    private readonly settingsService: SettingsService,
  ) {}

  private static readonly ALLOWED_SKIP_FIELDS = new Set([
    'acceptanceCriteria',
    'description',
    'labels',
    'storyPoints',
    'priority',
    'summary',
  ]);

  private evaluateConditions(
    ticket: JiraTicket,
    conditions: SkipCondition[],
  ): { skip: boolean; reason?: string } {
    for (const cond of conditions) {
      if (!ParserService.ALLOWED_SKIP_FIELDS.has(cond.field)) {
        this.logger.warn(`Skip condition references unknown field "${cond.field}" — skipping rule`);
        continue;
      }

      const raw = ticket[cond.field as keyof JiraTicket];
      const val = raw ?? '';

      switch (cond.operator) {
        case 'isEmpty':
          if (!val || (Array.isArray(val) && val.length === 0) || val === '')
            return { skip: true, reason: `${cond.field} is empty` };
          break;
        case 'isNotEmpty':
          if (val && (!Array.isArray(val) || val.length > 0) && val !== '')
            return { skip: true, reason: `${cond.field} is not empty` };
          break;
        case 'equals':
          if (String(val) === cond.value)
            return { skip: true, reason: `${cond.field} equals "${cond.value}"` };
          break;
        case 'notEquals':
          if (String(val) !== cond.value)
            return { skip: true, reason: `${cond.field} not equals "${cond.value}"` };
          break;
        case 'contains':
          if (String(val).includes(cond.value ?? ''))
            return { skip: true, reason: `${cond.field} contains "${cond.value}"` };
          break;
        case 'hasLabel':
          if (Array.isArray(val) && val.includes(cond.value ?? ''))
            return { skip: true, reason: `label "${cond.value}" present` };
          break;
      }
    }
    return { skip: false };
  }

  async parseTicket(
    ticket: JiraTicket,
    userId: string,
    userRole: string,
    langfuseTraceId?: string,
    skipScoringTrigger = false,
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

    const conditions: SkipCondition[] = config?.conditions ?? [];
    const triggerStatuses = config?.triggerStatuses ?? [];
    if (triggerStatuses.length > 0 && ticket.jiraStatus && !triggerStatuses.includes(ticket.jiraStatus)) {
      this.logger.log(`Skipping ${ticket.jiraKey}: Jira Status ${ticket.jiraStatus} not in trigger list`);
      await this.ticketRepository.update(ticket.id, {
        status: JiraTicketStatus.SKIPPED,
        lastError: `Skipped: Jira Status ${ticket.jiraStatus} not in trigger list`,
      });
      return null as unknown as ParsedRequirementDto;
    }

    if (conditions.length > 0) {
      const { skip, reason } = this.evaluateConditions(ticket, conditions);
      if (skip) {
        this.logger.log(`Skipping ${ticket.jiraKey}: ${reason}`);
        await this.ticketRepository.update(ticket.id, {
          status: JiraTicketStatus.SKIPPED,
          lastError: `Skipped: ${reason}`,
        });
        return null as unknown as ParsedRequirementDto;
      }
    }

    const assignments = config?.fieldsToExtract ?? [];

    // When no assignments are configured, treat all known fields as primary (backward compat).
    const getRole = (fieldId: string): FieldRole => {
      if (assignments.length === 0) return 'primary';
      return assignments.find((a) => a.id === fieldId)?.role ?? 'excluded';
    };

    const primaryFields: FieldSection[] = [];
    const contextFields: FieldSection[] = [];

    const addField = (fieldId: string, xmlTag: string, rawValue: string | null | undefined) => {
      if (rawValue == null) return;
      const role = getRole(fieldId);
      if (role === 'excluded') return;
      const entry: FieldSection = { xmlTag, content: `<${xmlTag}>${escapeXml(String(rawValue))}</${xmlTag}>` };
      (role === 'primary' ? primaryFields : contextFields).push(entry);
    };

    // description
    addField('description', 'description', ticket.description ?? null);

    // acceptanceCriteria — multi-element, handled separately
    const acRole = getRole('acceptanceCriteria');
    if (acRole !== 'excluded' && ticket.acceptanceCriteria !== undefined) {
      const acContent = buildAcceptanceCriteriaContent(ticket.acceptanceCriteria ?? []);
      (acRole === 'primary' ? primaryFields : contextFields).push({ xmlTag: 'acceptance_criteria', content: acContent });
    }

    addField('comments', 'comments', (ticket.customFields?.comments as string | null) ?? null);
    addField('priority', 'priority', ticket.priority ?? null);
    addField('labels', 'labels', ticket.labels?.join(', ') ?? null);
    addField('storyPoints', 'story_points', ticket.storyPoints != null ? String(ticket.storyPoints) : null);
    addField('sprint', 'sprint', (ticket.customFields?.sprint as string | null) ?? null);

    const userPrompt = buildParserUserPrompt({
      jiraKey: ticket.jiraKey,
      summary: ticket.summary,
      primaryFields,
      contextFields,
    });

    const callOptions: LlmCallOptions = {
      userId,
      userRole,
      actionType: LlmActionType.PARSING,
      relatedEntityType: undefined,
      relatedEntityId: ticket.id,
      langfuseTraceId,
    };

    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
      try {
        const llmSettings = await this.settingsService.getLlmSettings();
        const wf = (llmSettings as unknown as LlmConfig).requirementParsing;

        const result = await this.llmService.generateStructured(
          userPrompt,
          ParsedRequirementSchema,
          {
            maxTokens: wf?.maxTokens ?? 1024,
            temperature: wf?.temperature ?? 0.1,
            responseFormat: 'json',
            systemPrompt: PARSER_SYSTEM_PROMPT,
            timeoutMs: wf?.timeoutMs ?? 15000,
          },
          callOptions,
          'simple',
        );

        // On success: updateParsedFields sets SCORING and optionally triggers scoreTicket
        await this.jiraService.updateParsedFields(ticket.id, result.data as any, userId, userRole, skipScoringTrigger);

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
      await this.parsingQueue.add(
        'parse-ticket',
        { ticketId, userId, userRole },
        {
          jobId: `parse-${ticketId}`, // Deduplication
          attempts: 3,
          backoff: { type: 'exponential', delay: 2000 },
          removeOnComplete: true,
        },
      );
    }
    this.logger.log(`Enqueued ${ticketIds.length} tickets for parsing`);
  }
}
