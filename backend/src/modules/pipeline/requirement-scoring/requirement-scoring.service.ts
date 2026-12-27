import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { JiraTicket, JiraTicketStatus, getRequirementScoreLabel } from '../jira/entities/jira-ticket.entity';
import { LlmService } from '../../platform/llm/llm.service';
import { LlmActionType, RelatedEntityType } from '../../platform/llm/entities/token-usage.entity';
import { SettingsService } from '../../platform/settings/settings.service';
import type { LlmConfig } from '../../../config/llm.config';
import { GeneratorService } from '../generator/generator.service';
import { NotificationsService } from '../../platform/notifications/notifications.service';
import { NotificationType } from '../../platform/notifications/entities/notification.entity';
import { LangfuseService } from '../../../infrastructure/langfuse/langfuse.service';
import type { RequirementEvaluation, ScoreTicketResponseDto } from './dto/score-response.dto';
import { runRuleEngine, type RuleEngineInput } from './requirement-scoring-rule-engine';
import { ScoringCacheService } from './scoring-cache.service';
import {
  runConfigurableRuleEngine,
  type ConfigurableRuleInput,
} from '../../workspace/templates/configurable-rule-engine';
import { TemplateInheritanceService } from '../../workspace/templates/template-inheritance.service';

// Stage 2 system prompt: LLM validates the rule engine score and adjusts contextually
const HYBRID_VALIDATION_SYSTEM_PROMPT = `You are a Senior QA Analyst validating a requirement scoring system.

Your task:
1. Review the RULE ENGINE score (0-9) produced by deterministic rules.
2. Validate whether the score is fair given the story's <primary_fields> and <context_fields>.
3. When validating the score, consider the ticket's complexity and priority from the <context_fields>. High-point or high-priority tickets require stricter, more comprehensive acceptance criteria. Low-point/low-priority tickets can be graded more leniently.
4. Adjust if needed (e.g., if rules are too harsh or lenient for this specific context).
5. Produce ONLY valid JSON output.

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
    private readonly scoringCacheService: ScoringCacheService,
    private readonly inheritanceService: TemplateInheritanceService,
    @InjectQueue('requirement-scoring')
    private readonly scoringQueue: Queue,
    private readonly settingsService: SettingsService,
    private readonly langfuseService: LangfuseService,
  ) {}

  async scoreTicket(
    ticketId: string,
    requestingUserId: string,
    requestingUserRole: string,
    langfuseTraceId?: string,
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
    const projectConfig = this.scoringCacheService.getProjectConfig(ticket.projectId);

    const baseInput: RuleEngineInput & ConfigurableRuleInput = {
      title: ticket.summary ?? '',
      businessValue: ticket.description ?? '',
      acceptanceCriteria: ticket.acceptanceCriteria ?? [],
      constraints: [],
    };

    // Use configurable rules when a project config exists; fall back to built-in engine
    const ruleResult = projectConfig
      ? this.runConfigurableAsRuleResult(baseInput, projectConfig.rules)
      : runRuleEngine(baseInput);

    this.logger.log(`[Hybrid] Rule engine score for ${ticket.jiraKey}: ${ruleResult.score}/9`);

    // ── Stage 2: LLM validation (contextual adjustment) ─────────
    let llmSystemPrompt = projectConfig?.llmSystemPrompt ?? HYBRID_VALIDATION_SYSTEM_PROMPT;

    // Use dynamic prompt from Langfuse if configured
    if (projectConfig?.langfusePromptName) {
      const prompt = await this.langfuseService.getPrompt(projectConfig.langfusePromptName, 'production');
      if (prompt) {
        llmSystemPrompt = prompt.prompt;
        this.logger.log(`[Langfuse] Using dynamic prompt version ${prompt.version} for ${projectConfig.langfusePromptName}`);
      }
    }

    const userPrompt = this.buildHybridValidationPrompt(ticket, ruleResult);
    let rawResponse: string | undefined;

    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
      try {
        const llmSettings = await this.settingsService.getLlmSettings();
        const wf = (llmSettings as unknown as LlmConfig).requirementScoring;

        const response = await this.llmService.generate(
          userPrompt,
          {
            model: projectConfig?.llmModel || wf?.primaryModel || undefined,
            maxTokens: projectConfig?.llmMaxTokens ?? wf?.maxTokens ?? 1500,
            temperature: wf?.temperature ?? 0.1,
            systemPrompt: llmSystemPrompt,
            timeoutMs: wf?.timeoutMs ?? 20000,
          },
          {
            userId: requestingUserId,
            userRole: requestingUserRole,
            actionType: LlmActionType.REQUIREMENT_SCORING,
            relatedEntityType: RelatedEntityType.TICKET,
            relatedEntityId: ticketId,
            langfuseTraceId,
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

    const evaluation = this.parseHybridResponse(rawResponse!, ruleResult, projectConfig ?? undefined);

    // Route by score band.
    // When a project config is present, use its score-based thresholds (0-9).
    // Otherwise fall back to percentage-based defaults (80% → ready, 60% → review).
    const targetStatus = this.resolveTargetStatus(evaluation, projectConfig);

    const autoGenerate = targetStatus === JiraTicketStatus.GENERATION_QUEUED;
    const evalRecord: RequirementEvaluation = { ...evaluation, autoGenerateTriggered: autoGenerate };

    ticket.status = targetStatus;
    ticket.requirementScore = evaluation.totalScore;
    ticket.requirementScorePct = evaluation.totalPct;
    ticket.requirementScoredAt = new Date();
    ticket.requirementEvaluation = evalRecord as unknown as Record<string, any>;
    ticket.requirementScoreVersion = (ticket.requirementScoreVersion ?? 0) + 1;
    ticket.hitlRequired = evaluation.hitlRequired ?? false;
    await this.ticketRepository.save(ticket);

    if (targetStatus === JiraTicketStatus.GENERATION_QUEUED) {
      try {
        await this.generatorService.queueGeneration(
          {
            ticketIds: [ticketId],
            options: { testCaseTypes: ['positive', 'negative', 'boundary', 'edge_case'], priority: 'normal' },
          },
          requestingUserId,
          requestingUserRole,
        );
        this.logger.log(`Auto-queued generation for ${ticket.jiraKey} (score ${evaluation.totalScore}/9)`);
      } catch (err: any) {
        this.logger.warn(`Auto-generation failed for ${ticket.jiraKey}: ${err.message}`);
      }
    } else if (targetStatus === JiraTicketStatus.REVIEW_REQUIRED) {
      if (evaluation.hitlRequired) {
        await this.notificationsService.send(
          requestingUserId,
          NotificationType.HITL_REVIEW_REQUIRED,
          `[${ticket.jiraKey}] HITL Review Required`,
          evaluation.hitlReason ?? `LLM confidence below threshold — deterministic score ${evaluation.totalScore}/9 requires human validation.`,
          { ticketId, ticketKey: ticket.jiraKey, requirementScore: evaluation.totalScore, requirementScorePct: evaluation.totalPct, llmConfidence: evaluation.confidence, hitlReason: evaluation.hitlReason },
        );
      } else {
        await this.notificationsService.send(
          requestingUserId,
          NotificationType.REVIEW_REQUIRED,
          `[${ticket.jiraKey}] Review Required`,
          `Requirement score ${evaluation.totalPct}% — human review needed before generation.`,
          { ticketId, ticketKey: ticket.jiraKey, requirementScorePct: evaluation.totalPct },
        );
      }
    } else {
      await this.notificationsService.send(
        requestingUserId,
        NotificationType.TICKET_REJECTED,
        `[${ticket.jiraKey}] Ticket Rejected`,
        `Requirement score ${evaluation.totalPct}% is below the acceptance threshold.`,
        { ticketId, ticketKey: ticket.jiraKey, requirementScorePct: evaluation.totalPct },
      );
    }

    return {
      ticketId,
      requirementScore: evaluation.totalScore,
      requirementScorePct: evaluation.totalPct,
      requirementScoreLabel: getRequirementScoreLabel(evaluation.totalScore, evaluation.totalPct),
      requirementScoredAt: ticket.requirementScoredAt!,
      requirementEvaluation: evalRecord,
    };
  }

  private resolveTargetStatus(
    evaluation: { totalScore: number; totalPct: number; hitlRequired?: boolean },
    projectConfig: import('../../workspace/templates/template-inheritance.service').EffectiveConfig | null,
  ): JiraTicketStatus {
    // HITL always wins — low-confidence scores must not auto-generate
    if (evaluation.hitlRequired) return JiraTicketStatus.REVIEW_REQUIRED;

    if (projectConfig) {
      if (evaluation.totalScore > projectConfig.thresholdRefinement) return JiraTicketStatus.GENERATION_QUEUED;
      if (evaluation.totalScore > projectConfig.thresholdBlocker) return JiraTicketStatus.REVIEW_REQUIRED;
      return JiraTicketStatus.REJECTED;
    }
    // Pct-based fallback (no project config)
    if (evaluation.totalPct >= 80) return JiraTicketStatus.GENERATION_QUEUED;
    if (evaluation.totalPct >= 60) return JiraTicketStatus.REVIEW_REQUIRED;
    return JiraTicketStatus.REJECTED;
  }

  async enqueueScoreForTickets(ticketIds: string[], userId: string, userRole: string): Promise<void> {
    for (const ticketId of ticketIds) {
      await this.scoringQueue.add(
        'score-ticket',
        { ticketId, userId, userRole },
        {
          jobId: `score-${ticketId}`, // Deduplication
          attempts: 3,
          backoff: { type: 'exponential', delay: 2000 },
          removeOnComplete: true,
        },
      );
    }
    this.logger.log(`Enqueued ${ticketIds.length} tickets for scoring`);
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

    // Stage 1: rule engine using the overridden description as businessValue.
    // Mirror scoreTicket: use configurable rules when a project config exists.
    const projectConfig = this.scoringCacheService.getProjectConfig(ticket.projectId);

    const baseInput: RuleEngineInput & ConfigurableRuleInput = {
      title: ticket.summary ?? '',
      businessValue: descriptionOverride,
      acceptanceCriteria: ticket.acceptanceCriteria ?? [],
      constraints: [],
    };

    const ruleResult = projectConfig
      ? this.runConfigurableAsRuleResult(baseInput, projectConfig.rules)
      : runRuleEngine(baseInput);

    // Stage 2: LLM validation
    const simulatedTicket = { ...ticket, description: descriptionOverride };
    let llmSystemPrompt = projectConfig?.llmSystemPrompt ?? HYBRID_VALIDATION_SYSTEM_PROMPT;

    if (projectConfig?.langfusePromptName) {
      const prompt = await this.langfuseService.getPrompt(projectConfig.langfusePromptName, 'production');
      if (prompt) {
        llmSystemPrompt = prompt.prompt;
      }
    }

    const userPrompt = this.buildHybridValidationPrompt(simulatedTicket as JiraTicket, ruleResult);

    const llmSettings = await this.settingsService.getLlmSettings();
    const wf = (llmSettings as unknown as LlmConfig).requirementScoring;

    const response = await this.llmService.generate(
      userPrompt,
      {
        model: projectConfig?.llmModel || wf?.primaryModel || undefined,
        maxTokens: projectConfig?.llmMaxTokens ?? wf?.maxTokens ?? 1500,
        temperature: wf?.temperature ?? 0.1,
        systemPrompt: llmSystemPrompt,
        timeoutMs: wf?.timeoutMs ?? 20000,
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

    const evaluation = this.parseHybridResponse(response.content, ruleResult, projectConfig ?? undefined);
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

  /**
   * Adapts the configurable rule engine output to the shape expected by the rest of the pipeline.
   * Distributes fired-rule points into the 4 breakdown slots based on the rule's target field.
   */
  private runConfigurableAsRuleResult(
    input: ConfigurableRuleInput,
    rules: import('../../workspace/templates/entities/template.entity').ScoringRule[],
  ): ReturnType<typeof runRuleEngine> {
    const result = runConfigurableRuleEngine(rules, input);

    const breakdown = {
      title: { score: 0, max: 1, notes: 'Configurable rule engine' },
      businessValue: { score: 0, max: 2, notes: 'Configurable rule engine' },
      acceptanceCriteria: { score: 0, max: 3, notes: 'Configurable rule engine' },
      clarityConstraints: { score: 0, max: 3, notes: 'Configurable rule engine' },
    };

    for (const rule of rules) {
      if (!rule.enabled) continue;
      const fired = result.firedRules.some(f => f.name === rule.name);
      if (!fired) continue;
      const field = rule.condition?.field || rule.conditions?.[0]?.field;
      if (!field) continue;

      switch (field) {
        case 'title': breakdown.title.score += rule.points; break;
        case 'businessValue':
        case 'description': breakdown.businessValue.score += rule.points; break;
        case 'acceptanceCriteria': breakdown.acceptanceCriteria.score += rule.points; break;
        case 'constraints': breakdown.clarityConstraints.score += rule.points; break;
      }
    }

    return { score: result.score, breakdown, improvements: result.improvements };
  }

  private buildHybridValidationPrompt(ticket: JiraTicket, ruleResult: ReturnType<typeof runRuleEngine>): string {
    const acText = ticket.acceptanceCriteria?.length
      ? ticket.acceptanceCriteria.map((ac, i) => `      <criterion>${this.escapeXml(ac)}</criterion>`).join('\n')
      : '      <!-- No criteria provided -->';

    const descText = this.escapeXml(ticket.description ?? 'Not provided');
    const titleText = this.escapeXml(ticket.summary ?? 'Not provided');

    let contextXml = '';
    if (ticket.storyPoints != null) contextXml += `    <story_points>${ticket.storyPoints}</story_points>\n`;
    if (ticket.priority) contextXml += `    <priority>${this.escapeXml(ticket.priority)}</priority>\n`;
    if (ticket.labels && ticket.labels.length) contextXml += `    <labels>${this.escapeXml(ticket.labels.join(', '))}</labels>\n`;
    if (ticket.customFields?.sprint) contextXml += `    <sprint>${this.escapeXml(ticket.customFields.sprint)}</sprint>\n`;

    return `Rule Engine Score: ${ruleResult.score}/9

<ticket>
  <key>${this.escapeXml(ticket.jiraKey)}</key>
  <summary>${titleText}</summary>
  <primary_fields>
    <description>${descText}</description>
    <acceptance_criteria>
${acText}
    </acceptance_criteria>
  </primary_fields>
  <context_fields>
${contextXml || '    <!-- No context fields -->\n'  }  </context_fields>
</ticket>

Breakdown:
${JSON.stringify(ruleResult.breakdown, null, 2)}

Rule Engine Improvements:
${ruleResult.improvements.map((imp, i) => `${i + 1}. ${imp}`).join('\n') || 'None'}

Question: Is this score fair? Should it be adjusted? What are the top 3 improvements needed?

Respond ONLY with valid JSON (no markdown, no code blocks).`;
  }

  private escapeXml(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  private parseHybridResponse(
    raw: string,
    ruleResult: ReturnType<typeof runRuleEngine>,
    projectConfig?: { ruleEngineWeight: number; llmAdjustmentWeight: number; llmConfidenceThreshold: number; strategyMapping: Record<string, string> },
  ): Omit<RequirementEvaluation, 'autoGenerateTriggered'> & { totalScore: number; totalPct: number; hitlRequired: boolean; hitlReason?: string } {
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

    const rawAdjustment: number = typeof llmResponse.adjustment === 'number'
      ? Math.max(-1, Math.min(1, Math.round(llmResponse.adjustment)))
      : 0;

    const llmConfidence: number = typeof llmResponse.confidence === 'number' ? llmResponse.confidence : 70;
    const confidenceThreshold = projectConfig?.llmConfidenceThreshold ?? 70;

    // When LLM confidence is below the threshold, revert fully to deterministic rule engine:
    // - override weights to 1.0 / 0.0 so the formula reflects intent, not a side-effect of adjustment=0
    // - flag the ticket for Human-in-the-Loop review
    const lowConfidence = llmConfidence < confidenceThreshold;
    const adjustment = lowConfidence ? 0 : rawAdjustment;
    const rw = lowConfidence ? 1.0 : (projectConfig?.ruleEngineWeight ?? 0.5);
    const lw = lowConfidence ? 0.0 : (projectConfig?.llmAdjustmentWeight ?? 0.5);

    const hitlRequired = lowConfidence;
    const hitlReason = lowConfidence
      ? `LLM confidence ${llmConfidence}% is below threshold ${confidenceThreshold}% — reverted to 100% deterministic rule engine`
      : undefined;

    const combinedScore = (ruleResult.score * rw) + ((ruleResult.score + adjustment) * lw);
    const totalScore = Math.max(0, Math.min(9, Math.round(combinedScore)));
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
        : projectConfig
          ? this.inheritanceService.resolveStrategy(totalScore, projectConfig.strategyMapping)
          : totalScore >= 8 ? 'READY' : totalScore >= 5 ? 'QUICK_FIX' : 'MAJOR_REVISION';

    this.logger.log(
      `[Hybrid] rulesScore=${ruleResult.score} adjustment=${adjustment} rw=${rw} lw=${lw} finalScore=${totalScore} confidence=${llmConfidence} hitlRequired=${hitlRequired}`,
    );

    return {
      totalScore,
      totalPct,
      breakdown: ruleResult.breakdown,
      improvements,
      revisedStoryProposal,
      rulesScore: ruleResult.score,
      llmAdjustment: adjustment,
      confidence: llmConfidence,
      improvementStrategy,
      llmAnalysis: typeof llmResponse.reasoning === 'string' ? llmResponse.reasoning : '',
      hitlRequired,
      hitlReason,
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
