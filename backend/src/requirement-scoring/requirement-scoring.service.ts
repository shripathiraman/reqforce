import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { JiraTicket, JiraTicketStatus, getRequirementScoreLabel } from '../jira/entities/jira-ticket.entity';
import { LlmService } from '../llm/llm.service';
import { LlmActionType, RelatedEntityType } from '../llm/entities/token-usage.entity';
import { GeneratorService } from '../generator/generator.service';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationType } from '../notifications/entities/notification.entity';
import type { RequirementEvaluation, ScoreTicketResponseDto } from './dto/score-response.dto';

const SCORING_SYSTEM_PROMPT = `You are a Senior Business Analyst at ReqForce, a specialist in requirements engineering and AI-driven quality assurance. Your task is to evaluate the quality of a User Story extracted from Jira to ensure it is "test-ready" and clearly defines business intent.

Scoring Rubric (Total: 9 Points):

Title [0-1]:
1 point: Clear, concise, and follows the "As a [role], I want to [action], so that [value]" format (or equivalent clarity).
0 points: Vague, missing, or purely technical.

Business Value [0-2]:
2 points: Value is explicitly stated, quantified, or clearly linked to business goals.
1 point: Value is implied but not explicitly defined.
0 points: Missing or redundant.

Acceptance Criteria (AC) [0-3]:
3 points: Comprehensive, testable, and covers positive/negative scenarios.
1-2 points: Basic AC exists but lacks edge cases or clear boundaries.
0 points: No acceptance criteria provided.
Note: Gherkin scripts should be ignored for scoring purposes.

Clarity & Constraints [0-3]:
3 points: Technical details, constraints, and domain rules are clearly articulated.
1-2 points: Some clarity present but incomplete.
0 points: Vague or missing.

IMPORTANT: Your response MUST begin with exactly one digit (0-9) representing the total score.
Then provide a JSON block wrapped in \`\`\`json\`\`\` with keys:
- breakdown: object with keys title, businessValue, acceptanceCriteria, clarityConstraints — each with score (number), max (number), notes (string)
- improvements: array of strings describing what to improve
- revisedStoryProposal: string with improved user story text`;

@Injectable()
export class RequirementScoringService {
  private readonly logger = new Logger(RequirementScoringService.name);

  constructor(
    @InjectRepository(JiraTicket)
    private readonly ticketRepository: Repository<JiraTicket>,
    private readonly llmService: LlmService,
    private readonly generatorService: GeneratorService,
    private readonly notificationsService: NotificationsService,
    private readonly configService: ConfigService,
  ) {}

  async scoreTicket(
    ticketId: string,
    requestingUserId: string,
    requestingUserRole: string,
  ): Promise<ScoreTicketResponseDto> {
    const ticket = await this.ticketRepository.findOne({ where: { id: ticketId } });
    if (!ticket) {
      throw new NotFoundException(`Ticket ${ticketId} not found`);
    }

    // Set SCORING status at start
    await this.ticketRepository.update(ticketId, { status: JiraTicketStatus.SCORING });

    const MAX_RETRIES = this.configService.get<number>('scoring.maxRetries', 3);
    const RETRY_DELAY_MS = this.configService.get<number>('scoring.retryDelayMs', 2000);
    const { systemPrompt, userPrompt } = this.buildPrompt(ticket);

    let rawResponse: string | undefined;

    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
      try {
        const response = await this.llmService.generate(
          userPrompt,
          {
            maxTokens: this.configService.get<number>('llm.requirementScoring.maxTokens', 1200),
            temperature: this.configService.get<number>('llm.requirementScoring.temperature', 0.1),
            systemPrompt,
            timeoutMs: this.configService.get<number>('llm.requirementScoring.timeoutMs', 20000),
          },
          {
            userId: requestingUserId,
            userRole: requestingUserRole,
            actionType: LlmActionType.REQUIREMENT_SCORING,
            relatedEntityType: RelatedEntityType.TICKET,
            relatedEntityId: ticketId,
          },
          'simple',
        );
        rawResponse = response.content;
        break;
      } catch (err: any) {
        if (attempt === MAX_RETRIES) {
          await this.ticketRepository.update(ticketId, {
            status: JiraTicketStatus.NEEDS_FIX,
            lastError: err.message,
            scoreRetryCount: attempt,
          });
          await this.notificationsService.send(
            requestingUserId,
            NotificationType.SCORING_FAILED,
            `[${ticket.jiraKey}] Scoring Failed`,
            `Failed to score ticket after ${MAX_RETRIES} attempts: ${err.message}`,
            { ticketId, ticketKey: ticket.jiraKey },
          );
          this.logger.error(`Scoring exhausted retries for ${ticket.jiraKey}: ${err.message}`);
          throw err;
        }
        await this.ticketRepository.update(ticketId, { scoreRetryCount: attempt });
        this.logger.warn(`Score attempt ${attempt}/${MAX_RETRIES} failed for ${ticket.jiraKey}: ${err.message}`);
        await new Promise(r => setTimeout(r, RETRY_DELAY_MS * attempt));
      }
    }

    const evaluation = this.parseScoreResponse(rawResponse!);

    // Route by score band
    if (evaluation.totalPct >= 80) {
      ticket.status = JiraTicketStatus.GENERATION_QUEUED;
      const evalRecord: RequirementEvaluation = { ...evaluation, autoGenerateTriggered: true };
      ticket.requirementScore = evaluation.totalScore;
      ticket.requirementScorePct = evaluation.totalPct;
      ticket.requirementScoredAt = new Date();
      ticket.requirementEvaluation = evalRecord as unknown as Record<string, any>;
      ticket.requirementScoreVersion = (ticket.requirementScoreVersion ?? 0) + 1;
      await this.ticketRepository.save(ticket);

      try {
        await this.generatorService.queueGeneration(
          {
            ticketIds: [ticketId],
            options: { testCaseTypes: ['positive', 'negative', 'boundary', 'edge_case'], priority: 'normal' },
          },
          requestingUserId,
          requestingUserRole,
        );
        this.logger.log(`Auto-queued generation for ${ticket.jiraKey} (${evaluation.totalPct}%)`);
      } catch (err: any) {
        this.logger.warn(`Auto-generation failed for ${ticket.jiraKey}: ${err.message}`);
      }

      return {
        ticketId,
        requirementScore: evaluation.totalScore,
        requirementScorePct: evaluation.totalPct,
        requirementScoreLabel: getRequirementScoreLabel(evaluation.totalScore, evaluation.totalPct),
        requirementScoredAt: ticket.requirementScoredAt!,
        requirementEvaluation: evalRecord,
      };
    } else if (evaluation.totalPct >= 60) {
      ticket.status = JiraTicketStatus.REVIEW_REQUIRED;
      const evalRecord: RequirementEvaluation = { ...evaluation, autoGenerateTriggered: false };
      ticket.requirementScore = evaluation.totalScore;
      ticket.requirementScorePct = evaluation.totalPct;
      ticket.requirementScoredAt = new Date();
      ticket.requirementEvaluation = evalRecord as unknown as Record<string, any>;
      ticket.requirementScoreVersion = (ticket.requirementScoreVersion ?? 0) + 1;
      await this.ticketRepository.save(ticket);

      await this.notificationsService.send(
        requestingUserId,
        NotificationType.REVIEW_REQUIRED,
        `[${ticket.jiraKey}] Review Required`,
        `Requirement score ${evaluation.totalPct}% — human review needed before generation.`,
        { ticketId, ticketKey: ticket.jiraKey, requirementScorePct: evaluation.totalPct },
      );

      return {
        ticketId,
        requirementScore: evaluation.totalScore,
        requirementScorePct: evaluation.totalPct,
        requirementScoreLabel: getRequirementScoreLabel(evaluation.totalScore, evaluation.totalPct),
        requirementScoredAt: ticket.requirementScoredAt!,
        requirementEvaluation: evalRecord,
      };
    } else {
      ticket.status = JiraTicketStatus.REJECTED;
      const evalRecord: RequirementEvaluation = { ...evaluation, autoGenerateTriggered: false };
      ticket.requirementScore = evaluation.totalScore;
      ticket.requirementScorePct = evaluation.totalPct;
      ticket.requirementScoredAt = new Date();
      ticket.requirementEvaluation = evalRecord as unknown as Record<string, any>;
      ticket.requirementScoreVersion = (ticket.requirementScoreVersion ?? 0) + 1;
      await this.ticketRepository.save(ticket);

      await this.notificationsService.send(
        requestingUserId,
        NotificationType.TICKET_REJECTED,
        `[${ticket.jiraKey}] Ticket Rejected`,
        `Requirement score ${evaluation.totalPct}% is below the 60% threshold.`,
        { ticketId, ticketKey: ticket.jiraKey, requirementScorePct: evaluation.totalPct },
      );

      return {
        ticketId,
        requirementScore: evaluation.totalScore,
        requirementScorePct: evaluation.totalPct,
        requirementScoreLabel: getRequirementScoreLabel(evaluation.totalScore, evaluation.totalPct),
        requirementScoredAt: ticket.requirementScoredAt!,
        requirementEvaluation: evalRecord,
      };
    }
  }

  async enqueueScoreForTickets(ticketIds: string[], userId: string, userRole: string): Promise<void> {
    for (const ticketId of ticketIds) {
      setImmediate(async () => {
        try {
          await this.scoreTicket(ticketId, userId, userRole);
        } catch (err: any) {
          this.logger.warn(`Background scoring failed for ${ticketId}: ${err.message}`);
        }
      });
    }
  }

  async simulateScore(
    ticketId: string,
    descriptionOverride: string,
    requestingUserId: string,
    requestingUserRole: string,
  ): Promise<ScoreTicketResponseDto> {
    const ticket = await this.ticketRepository.findOne({ where: { id: ticketId } });
    if (!ticket) {
      throw new NotFoundException(`Ticket ${ticketId} not found`);
    }

    const acText = ticket.acceptanceCriteria?.length
      ? ticket.acceptanceCriteria.map((ac, i) => `${i + 1}. ${ac}`).join('\n')
      : 'Not provided';

    const userPrompt = `Score this Jira ticket:
Title: ${ticket.summary ?? 'Not provided'}
Description: ${descriptionOverride}
Acceptance Criteria:
${acText}`;

    const response = await this.llmService.generate(
      userPrompt,
      {
        maxTokens: this.configService.get<number>('llm.requirementScoring.maxTokens', 1200),
        temperature: this.configService.get<number>('llm.requirementScoring.temperature', 0.1),
        systemPrompt: SCORING_SYSTEM_PROMPT,
        timeoutMs: this.configService.get<number>('llm.requirementScoring.timeoutMs', 20000),
      },
      {
        userId: requestingUserId,
        userRole: requestingUserRole,
        actionType: LlmActionType.REQUIREMENT_SCORING,
        relatedEntityType: RelatedEntityType.TICKET,
        relatedEntityId: ticketId,
      },
      'simple',
    );

    const evaluation = this.parseScoreResponse(response.content);
    const evalRecord: RequirementEvaluation = { ...evaluation, autoGenerateTriggered: false };

    return {
      ticketId,
      requirementScore: evaluation.totalScore,
      requirementScorePct: evaluation.totalPct,
      requirementScoreLabel: getRequirementScoreLabel(evaluation.totalScore, evaluation.totalPct),
      requirementScoredAt: new Date(),
      requirementEvaluation: evalRecord,
    };
  }

  async getEvaluation(ticketId: string): Promise<ScoreTicketResponseDto> {
    const ticket = await this.ticketRepository.findOne({ where: { id: ticketId } });
    if (!ticket) {
      throw new NotFoundException(`Ticket ${ticketId} not found`);
    }

    return {
      ticketId,
      requirementScore: ticket.requirementScore ?? 0,
      requirementScorePct: ticket.requirementScorePct ?? 0,
      requirementScoreLabel: getRequirementScoreLabel(ticket.requirementScore, ticket.requirementScorePct),
      requirementScoredAt: ticket.requirementScoredAt ?? new Date(),
      requirementEvaluation: (ticket.requirementEvaluation as RequirementEvaluation) ?? this.emptyEvaluation(),
    };
  }

  private buildPrompt(ticket: JiraTicket): { systemPrompt: string; userPrompt: string } {
    const acText = ticket.acceptanceCriteria?.length
      ? ticket.acceptanceCriteria.map((ac, i) => `${i + 1}. ${ac}`).join('\n')
      : 'Not provided';

    const userPrompt = `Score this Jira ticket:
Title: ${ticket.summary ?? 'Not provided'}
Description: ${ticket.description ?? 'Not provided'}
Acceptance Criteria:
${acText}`;

    return { systemPrompt: SCORING_SYSTEM_PROMPT, userPrompt };
  }

  private parseScoreResponse(raw: string): Omit<RequirementEvaluation, 'autoGenerateTriggered'> & { totalScore: number; totalPct: number } {
    const firstChar = raw.trim().charAt(0);
    const totalScore = parseInt(firstChar, 10);

    if (isNaN(totalScore) || totalScore < 0 || totalScore > 9) {
      this.logger.warn(`LLM returned unparseable score: "${firstChar}" — defaulting to 0`);
      return this.emptyEvaluation();
    }

    const totalPct = Math.round((totalScore / 9) * 100);

    let breakdown = {
      title: { score: 0, max: 1, notes: '' },
      businessValue: { score: 0, max: 2, notes: '' },
      acceptanceCriteria: { score: 0, max: 3, notes: '' },
      clarityConstraints: { score: 0, max: 3, notes: '' },
    };
    let improvements: string[] = [];
    let revisedStoryProposal = '';

    const jsonMatch = raw.match(/```json\s*([\s\S]*?)```/i);
    if (jsonMatch) {
      try {
        const parsed = JSON.parse(jsonMatch[1]);
        if (parsed.breakdown) breakdown = { ...breakdown, ...parsed.breakdown };
        if (Array.isArray(parsed.improvements)) improvements = parsed.improvements;
        if (parsed.revisedStoryProposal) revisedStoryProposal = parsed.revisedStoryProposal;
      } catch {
        this.logger.warn('Failed to parse LLM JSON block — using defaults');
      }
    }

    return { totalScore, totalPct, breakdown, improvements, revisedStoryProposal };
  }

  private emptyEvaluation(): Omit<RequirementEvaluation, 'autoGenerateTriggered'> & { totalScore: number; totalPct: number } {
    return {
      totalScore: 0,
      totalPct: 0,
      breakdown: {
        title: { score: 0, max: 1, notes: 'Could not evaluate' },
        businessValue: { score: 0, max: 2, notes: 'Could not evaluate' },
        acceptanceCriteria: { score: 0, max: 3, notes: 'Could not evaluate' },
        clarityConstraints: { score: 0, max: 3, notes: 'Could not evaluate' },
      },
      improvements: [],
      revisedStoryProposal: '',
    };
  }
}
