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
import { runRuleEngine, type RuleEngineInput } from './requirement-scoring-rule-engine';

// Stage 2 system prompt: LLM validates the rule engine score and adjusts contextually
const HYBRID_VALIDATION_SYSTEM_PROMPT = `You are a Senior QA Analyst validating a requirement scoring system.

Your task:
1. Review the RULE ENGINE score (0-9) produced by deterministic rules.
2. Validate whether the score is fair given the story's context.
3. Adjust if needed (e.g., if rules are too harsh or lenient for this specific domain).
4. Produce ONLY valid JSON output.

You MUST respond with ONLY valid JSON, no markdown, no backticks, no preamble.

Response format:
{
  "validated": true,
  "adjustment": 0,
  "reasoning": "string explaining any adjustment",
  "improvements": ["improvement 1", "improvement 2", "improvement 3"],
  "improvementStrategy": "QUICK_FIX",
  "confidence": 85,
  "revisedStory": {
    "title": "improved title",
    "businessValue": "improved value with metric",
    "acceptanceCriteria": ["AC 1", "AC 2", "AC 3"],
    "constraints": ["constraint 1", "constraint 2"]
  }
}

Rules:
- adjustment must be -1, 0, or +1 only
- improvementStrategy: "QUICK_FIX" if 1-2 improvements needed, "MAJOR_REVISION" if 3+ needed, "READY" if score is 8-9
- confidence is 0-100 reflecting how certain you are of the final score`;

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

    // ── Stage 1: Rule Engine (deterministic, ~1ms) ──────────────
    const ruleInput: RuleEngineInput = {
      title: ticket.summary ?? '',
      businessValue: ticket.description ?? '',
      acceptanceCriteria: ticket.acceptanceCriteria ?? [],
      constraints: [],
    };
    const ruleResult = runRuleEngine(ruleInput);
    this.logger.log(`[Hybrid] Rule engine score for ${ticket.jiraKey}: ${ruleResult.score}/9`);

    // ── Stage 2: LLM validation (contextual adjustment) ─────────
    const userPrompt = this.buildHybridValidationPrompt(ticket, ruleResult);
    let rawResponse: string | undefined;

    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
      try {
        const response = await this.llmService.generate(
          userPrompt,
          {
            maxTokens: this.configService.get<number>('llm.requirementScoring.maxTokens', 1500),
            temperature: this.configService.get<number>('llm.requirementScoring.temperature', 0.1),
            systemPrompt: HYBRID_VALIDATION_SYSTEM_PROMPT,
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

    const evaluation = this.parseHybridResponse(rawResponse!, ruleResult);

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

    // Stage 1: rule engine using the overridden description as businessValue
    const ruleInput: RuleEngineInput = {
      title: ticket.summary ?? '',
      businessValue: descriptionOverride,
      acceptanceCriteria: ticket.acceptanceCriteria ?? [],
      constraints: [],
    };
    const ruleResult = runRuleEngine(ruleInput);

    // Stage 2: LLM validation
    const simulatedTicket = { ...ticket, description: descriptionOverride };
    const userPrompt = this.buildHybridValidationPrompt(simulatedTicket as JiraTicket, ruleResult);

    const response = await this.llmService.generate(
      userPrompt,
      {
        maxTokens: this.configService.get<number>('llm.requirementScoring.maxTokens', 1500),
        temperature: this.configService.get<number>('llm.requirementScoring.temperature', 0.1),
        systemPrompt: HYBRID_VALIDATION_SYSTEM_PROMPT,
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

    const evaluation = this.parseHybridResponse(response.content, ruleResult);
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

  private buildHybridValidationPrompt(ticket: JiraTicket, ruleResult: ReturnType<typeof runRuleEngine>): string {
    const acText = ticket.acceptanceCriteria?.length
      ? ticket.acceptanceCriteria.map((ac, i) => `${i + 1}. ${ac}`).join('\n')
      : 'Not provided';

    return `Rule Engine Score: ${ruleResult.score}/9

Story:
- Title: "${ticket.summary ?? 'Not provided'}"
- Business Value: "${ticket.description ?? 'Not provided'}"
- AC Count: ${ticket.acceptanceCriteria?.length ?? 0}
- Constraints Count: 0

Acceptance Criteria:
${acText}

Breakdown:
${JSON.stringify(ruleResult.breakdown, null, 2)}

Rule Engine Improvements:
${ruleResult.improvements.map((imp, i) => `${i + 1}. ${imp}`).join('\n') || 'None'}

Question: Is this score fair? Should it be adjusted? What are the top 3 improvements needed?

Respond ONLY with valid JSON (no markdown, no code blocks).`;
  }

  private parseHybridResponse(
    raw: string,
    ruleResult: ReturnType<typeof runRuleEngine>,
  ): Omit<RequirementEvaluation, 'autoGenerateTriggered'> & { totalScore: number; totalPct: number } {
    // Strip markdown fences if present
    let jsonStr = raw.trim();
    if (jsonStr.startsWith('```json')) jsonStr = jsonStr.slice(7);
    if (jsonStr.startsWith('```')) jsonStr = jsonStr.slice(3);
    if (jsonStr.endsWith('```')) jsonStr = jsonStr.slice(0, -3);
    jsonStr = jsonStr.trim();

    let llmResponse: any;
    try {
      llmResponse = JSON.parse(jsonStr);
    } catch {
      this.logger.warn('Hybrid LLM response unparseable — falling back to rule engine score');
      llmResponse = this.buildFallbackLlmResponse(ruleResult);
    }

    const adjustment: number = typeof llmResponse.adjustment === 'number'
      ? Math.max(-1, Math.min(1, Math.round(llmResponse.adjustment)))
      : 0;

    const totalScore = Math.max(0, Math.min(9, ruleResult.score + adjustment));
    const totalPct = Math.round((totalScore / 9) * 100);

    // Build revised story proposal from LLM revisedStory if provided
    let revisedStoryProposal = '';
    if (llmResponse.revisedStory) {
      const rs = llmResponse.revisedStory;
      const parts: string[] = [];
      if (rs.title) parts.push(`Title: ${rs.title}`);
      if (rs.businessValue) parts.push(`Business Value: ${rs.businessValue}`);
      if (Array.isArray(rs.acceptanceCriteria) && rs.acceptanceCriteria.length) {
        parts.push(`Acceptance Criteria:\n${rs.acceptanceCriteria.map((ac: string, i: number) => `${i + 1}. ${ac}`).join('\n')}`);
      }
      if (Array.isArray(rs.constraints) && rs.constraints.length) {
        parts.push(`Constraints:\n${rs.constraints.map((c: string) => `- ${c}`).join('\n')}`);
      }
      revisedStoryProposal = parts.join('\n\n');
    }

    const improvements: string[] = Array.isArray(llmResponse.improvements) && llmResponse.improvements.length
      ? llmResponse.improvements
      : ruleResult.improvements;

    const improvementStrategy: 'QUICK_FIX' | 'MAJOR_REVISION' | 'READY' =
      ['QUICK_FIX', 'MAJOR_REVISION', 'READY'].includes(llmResponse.improvementStrategy)
        ? llmResponse.improvementStrategy
        : totalScore >= 8 ? 'READY' : totalScore >= 5 ? 'QUICK_FIX' : 'MAJOR_REVISION';

    this.logger.log(
      `[Hybrid] rulesScore=${ruleResult.score} adjustment=${adjustment} finalScore=${totalScore} confidence=${llmResponse.confidence ?? 70}`,
    );

    return {
      totalScore,
      totalPct,
      breakdown: ruleResult.breakdown,
      improvements,
      revisedStoryProposal,
      rulesScore: ruleResult.score,
      llmAdjustment: adjustment,
      confidence: typeof llmResponse.confidence === 'number' ? llmResponse.confidence : 70,
      improvementStrategy,
      llmAnalysis: typeof llmResponse.reasoning === 'string' ? llmResponse.reasoning : '',
    };
  }

  private buildFallbackLlmResponse(ruleResult: ReturnType<typeof runRuleEngine>): any {
    const score = ruleResult.score;
    return {
      validated: true,
      adjustment: 0,
      reasoning: 'LLM validation skipped due to parse error; trusting rule engine.',
      improvements: ruleResult.improvements,
      improvementStrategy: score <= 4 ? 'MAJOR_REVISION' : score <= 7 ? 'QUICK_FIX' : 'READY',
      confidence: 60,
      revisedStory: null,
    };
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
