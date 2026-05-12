import { Processor, WorkerHost, OnWorkerEvent } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Job } from 'bullmq';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ConfigService } from '@nestjs/config';
import { LlmService, LlmCallOptions } from '../../platform/llm/llm.service';
import { BudgetManagerService } from '../../platform/llm/budget-manager.service';
import { GenerationJob, GenerationJobStatus } from './entities/generation-job.entity';
import { TestCase, TestCaseType, TestCasePriority, TestCaseStatus } from './entities/test-case.entity';
import { TestStep } from './entities/test-step.entity';
import { GenerationOutputSchema, GenerationOutput } from './schemas/test-case.schema';
import { GENERATOR_SYSTEM_PROMPT, buildGeneratorUserPrompt } from './generator-prompt.template';
import { LlmActionType, RelatedEntityType } from '../../platform/llm/entities/token-usage.entity';
import { SettingsService } from '../../platform/settings/settings.service';
import { LangfuseService } from '../../../infrastructure/langfuse/langfuse.service';
import type { LlmConfig } from '../../../config/llm.config';
import { NotificationsService } from '../../platform/notifications/notifications.service';
import { NotificationType } from '../../platform/notifications/entities/notification.entity';
import { JiraTicket, JiraTicketStatus } from '../jira/entities/jira-ticket.entity';

/**
 * Generator Worker Processor
 *
 * BullMQ worker that processes test case generation jobs (per backend.md Section 4.2).
 *
 * Flow per job:
 *   1. BudgetManagerService.checkBudget()
 *   2. Build prompt from parsed ticket fields
 *   3. Call OpenAI GPT-4o via LlmService
 *   4. Validate response with Zod schema
 *   5. Store test cases + steps in PostgreSQL
 *   6. Update job status + send notifications
 *
 * Queue config (per backend.md Section 7.4):
 *   - Concurrency: 1 (MVP)
 *   - Max retries: 2
 *   - Backoff: exponential (1s, 3s)
 *   - Job timeout: 120s
 */
export interface GenerationJobData {
  ticketId: string;
  ticketKey: string;
  parsedFields: {
    storyId: string;
    title: string;
    module: string;
    description: string;
    acceptanceCriteria: string[];
  };
  userId: string;
  userRole: string;
  generationJobId: string;
  options?: {
    testCaseTypes?: string[];
    priority?: 'normal' | 'high';
  };
}

@Processor('generation', {
  concurrency: 1, // Sequential in MVP
  limiter: {
    max: 1,
    duration: 1000,
  },
})
export class GeneratorWorkerProcessor extends WorkerHost {
  private readonly logger = new Logger(GeneratorWorkerProcessor.name);

  constructor(
    @InjectRepository(GenerationJob)
    private readonly jobRepository: Repository<GenerationJob>,
    @InjectRepository(TestCase)
    private readonly testCaseRepository: Repository<TestCase>,
    @InjectRepository(TestStep)
    private readonly testStepRepository: Repository<TestStep>,
    @InjectRepository(JiraTicket)
    private readonly ticketRepository: Repository<JiraTicket>,
    private readonly llmService: LlmService,
    private readonly budgetManager: BudgetManagerService,
    private readonly configService: ConfigService,
    private readonly notificationsService: NotificationsService,
    private readonly eventEmitter: EventEmitter2,
    private readonly settingsService: SettingsService,
    private readonly langfuse: LangfuseService,
  ) {
    super();
  }

  /**
   * Process a single generation job.
   */
  async process(job: Job<GenerationJobData>): Promise<any> {
    const { ticketId, ticketKey, parsedFields, userId, userRole, generationJobId } = job.data;

    this.logger.log(`Processing generation job for ticket: ${ticketKey}`);

    // Update job status to processing
    await this.updateJobStatus(generationJobId, GenerationJobStatus.PROCESSING, {
      stage: 'starting',
      progress: 0,
    });

    // ── Ticket: GENERATING ──────────────────────────────────
    await this.ticketRepository.update(ticketId, {
      status: JiraTicketStatus.GENERATING,
    });

    try {
      // Step 1: Check budget
      await this.updateJobProgress(generationJobId, 'budget_check', 10);
      const budgetCheck = await this.budgetManager.checkBudget(
        userId,
        userRole,
        'generation',
        0.02, // Estimated cost ~€0.02 per generation
      );

      if (!budgetCheck.allowed) {
        throw new Error(`Budget check failed: ${budgetCheck.reason}`);
      }

      // Step 2: Build prompt
      await this.updateJobProgress(generationJobId, 'building_prompt', 20);
      const userPrompt = buildGeneratorUserPrompt(parsedFields);

      // Step 3: Call LLM (provider routing and fallback handled by LlmService)
      await this.updateJobProgress(generationJobId, 'generating', 40);
      const callOptions: LlmCallOptions = {
        userId,
        userRole,
        actionType: LlmActionType.GENERATION,
        relatedEntityType: RelatedEntityType.TICKET,
        relatedEntityId: ticketId,
      };

      const llmSettings = await this.settingsService.getLlmSettings();
      const wf = (llmSettings as unknown as LlmConfig).testCaseGeneration;

      const response = await this.llmService.generate(
        userPrompt,
        {
          maxTokens: wf?.maxTokens ?? 4096,
          temperature: wf?.temperature ?? 0.3,
          responseFormat: 'json',
          systemPrompt: GENERATOR_SYSTEM_PROMPT,
          timeoutMs: wf?.timeoutMs ?? 60000,
        },
        callOptions,
        'large',
      );

      // Step 4: Parse and validate response
      await this.updateJobProgress(generationJobId, 'validating', 70);
      let generationOutput: GenerationOutput;

      try {
        const rawJson = this.extractJson(response.content);
        const parsed = JSON.parse(rawJson);
        generationOutput = GenerationOutputSchema.parse(parsed);
      } catch (parseError: any) {
        this.logger.warn(`Validation failed, attempting corrective retry: ${parseError.message}`);

        // Retry with corrective prompt
        const correctivePrompt = `The previous response did not match the required schema.\nErrors: ${parseError.message}\nPlease regenerate following the exact schema provided.\n\nOriginal request:\n${userPrompt}`;

        const retryResponse = await this.llmService.generate(
          correctivePrompt,
          {
            maxTokens: wf?.maxTokens ?? 4096,
            temperature: wf?.temperature ?? 0.3,
            responseFormat: 'json',
            systemPrompt: GENERATOR_SYSTEM_PROMPT,
            timeoutMs: wf?.timeoutMs ?? 60000,
          },
          callOptions,
          'large',
        );

        const retryJson = this.extractJson(retryResponse.content);
        const retryParsed = JSON.parse(retryJson);
        generationOutput = GenerationOutputSchema.parse(retryParsed);
      }

      // Step 5: Delete existing test cases and store new ones
      await this.updateJobProgress(generationJobId, 'storing', 85);

      // Remove existing test cases and their associated steps (cascade delete should handle steps)
      await this.testCaseRepository.delete({ ticketId });
      this.logger.log(`Cleared existing test cases for ticket ${ticketKey} before saving new generation`);

      const savedTestCases = await this.storeTestCases(
        generationOutput,
        ticketId,
        ticketKey,
        generationJobId,
        userId,
        response,
      );

      // Aggregate token usage and cost from saved test cases
      const totalInputTokens = savedTestCases.reduce((sum, tc) => sum + (tc.tokensInput || 0), 0);
      const totalOutputTokens = savedTestCases.reduce((sum, tc) => sum + (tc.tokensOutput || 0), 0);
      const totalCost = savedTestCases.reduce((sum, tc) => sum + (Number(tc.generationCost) || 0), 0);
      const coverageSummary = generationOutput.coverageSummary || {};

      // Step 6: Mark job complete
      await this.updateJobStatus(generationJobId, GenerationJobStatus.COMPLETED, {
        stage: 'completed',
        progress: 100,
        testCasesGenerated: savedTestCases.length,
        positiveCount: coverageSummary.positive || 0,
        negativeCount: coverageSummary.negative || 0,
        boundaryCount: coverageSummary.boundary || 0,
        edgeCaseCount: coverageSummary.edgeCase || 0,
        inputTokens: totalInputTokens,
        outputTokens: totalOutputTokens,
        estimatedCostEur: totalCost,
        coverageSummary,
      });

      // ── Ticket: GENERATED ────────────────────────────────────
      await this.ticketRepository.update(ticketId, {
        status: JiraTicketStatus.GENERATED,
      });

      // Emit event for downstream consumers (e.g. evaluation pipeline)
      this.eventEmitter.emit('ticket.status.generated', {
        ticketId,
        ticketKey,
        testCaseCount: savedTestCases.length,
        testCaseIds: savedTestCases.map((tc) => tc.id),
        userId,
      });

      // Send success notification
      await this.notificationsService.send(
        userId,
        NotificationType.GENERATION_COMPLETE,
        'Test Case Generation Complete',
        `Completed generation for ${ticketKey}. ${savedTestCases.length} test cases created.`,
        { ticketKey, ticketId, testCaseCount: savedTestCases.length, jobId: generationJobId },
      );

      // Send approval needed notification
      await this.notificationsService.send(
        userId,
        NotificationType.APPROVAL_NEEDED,
        `[${ticketKey}] Review Required`,
        `AI has generated ${savedTestCases.length} test cases that require your approval.`,
        { ticketKey, ticketId, jobId: generationJobId },
      );

      this.logger.log({
        message: `Generation complete for ${ticketKey}`,
        testCases: savedTestCases.length,
        coverage: generationOutput.coverageSummary,
      });

      this.langfuse.event('no-trace', 'generation_complete', {
        jobId: generationJobId,
        ticketKey,
        testCasesGenerated: savedTestCases.length,
      });

      return {
        testCasesGenerated: savedTestCases.length,
        testCaseIds: savedTestCases.map((tc) => tc.testCaseId),
      };
    } catch (error: any) {
      this.logger.error(`Generation failed for ${ticketKey}: ${error.message}`);

      await this.updateJobStatus(generationJobId, GenerationJobStatus.FAILED, {
        stage: 'failed',
        progress: 0,
        error: error.message,
      });

      await this.jobRepository.update(generationJobId, {
        errorMessage: error.message,
      });

      // Do NOT revert ticket status here — BullMQ will retry automatically.
      // The onFailed hook handles the terminal NEEDS_FIX state after retries are exhausted.

      throw error;
    }
  }

  @OnWorkerEvent('failed')
  async onFailed(job: Job<GenerationJobData>, error: Error): Promise<void> {
    const maxAttempts = job.opts.attempts ?? 3;
    const isExhausted = job.attemptsMade >= maxAttempts;
    if (!isExhausted) return;

    const { ticketId, ticketKey, userId, generationJobId } = job.data;

    await this.ticketRepository.update(ticketId, {
      status: JiraTicketStatus.NEEDS_FIX,
      lastError: error.message,
    });

    await this.notificationsService.send(
      userId,
      NotificationType.GENERATION_FAILED,
      'Generation Failed — Needs Fix',
      `Ticket ${ticketKey} failed after all retries: ${error.message}`,
      { ticketId, ticketKey, jobId: generationJobId },
    );

    this.logger.error(`Generation exhausted retries for ${ticketKey}: ${error.message}`);
  }

  // ─── Private Helpers ───────────────────────────────────────

  private async storeTestCases(
    output: GenerationOutput,
    ticketId: string,
    ticketKey: string,
    jobId: string,
    userId: string,
    llmResponse: any,
  ): Promise<TestCase[]> {
    const savedTestCases: TestCase[] = [];

    const costPerCase = (llmResponse.costEuro || 0) / output.testCases.length;
    const tokensInputPerCase = Math.floor((llmResponse.usage?.inputTokens || 0) / output.testCases.length);
    const tokensOutputPerCase = Math.floor((llmResponse.usage?.outputTokens || 0) / output.testCases.length);

    for (const tc of output.testCases) {
      const testCase = this.testCaseRepository.create({
        ticketId,
        title: tc.title,
        module: tc.module,
        type: tc.type as TestCaseType,
        priority: tc.priority as TestCasePriority,
        status: TestCaseStatus.PENDING_REVIEW,
        tags: tc.tags,
        traceabilityLink: ticketKey,
        generatedByModel: llmResponse.model || 'unknown',
        generatedByProvider: llmResponse.provider || 'unknown',
        tokensInput: tokensInputPerCase,
        tokensOutput: tokensOutputPerCase,
        generationCost: costPerCase,
        generationJobId: jobId,
        createdBy: userId,
      });

      const savedCase = await this.testCaseRepository.save(testCase);

      // Save steps
      for (const step of tc.steps) {
        const testStep = this.testStepRepository.create({
          testCaseId: savedCase.id,
          stepNumber: step.stepNumber,
          action: step.action,
          inputData: step.inputData,
          expectedResult: step.expectedResult,
          precondition: step.precondition,
        });

        await this.testStepRepository.save(testStep);
      }

      savedTestCases.push(savedCase);
    }

    return savedTestCases;
  }

  private async updateJobStatus(
    jobId: string,
    status: GenerationJobStatus,
    progress: Record<string, any>,
  ): Promise<void> {
    const updateData: Partial<GenerationJob> = {
      status,
      progress,
    };

    if (status === GenerationJobStatus.PROCESSING) {
      updateData.startedAt = new Date();
    }
    if (status === GenerationJobStatus.COMPLETED || status === GenerationJobStatus.FAILED) {
      updateData.completedAt = new Date();
    }

    await this.jobRepository.update(jobId, updateData);
  }

  private async updateJobProgress(
    jobId: string,
    stage: string,
    progress: number,
  ): Promise<void> {
    await this.jobRepository.update(jobId, {
      progress: { stage, progress } as any,
    });
  }

  private extractJson(content: string): string {
    const jsonBlockMatch = content.match(/```(?:json)?\s*\n?([\s\S]*?)\n?```/);
    if (jsonBlockMatch) return jsonBlockMatch[1].trim();
    const jsonMatch = content.match(/(\{[\s\S]*\}|\[[\s\S]*\])/);
    if (jsonMatch) return jsonMatch[1].trim();
    return content.trim();
  }
}
