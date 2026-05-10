import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Job } from 'bullmq';
import { In, Repository } from 'typeorm';
import { JiraTicket } from '../jira/entities/jira-ticket.entity';
import { TestCase, TestCaseStatus } from '../generator/entities/test-case.entity';
import { TestStep } from '../generator/entities/test-step.entity';
import { EvaluationRun, EvaluationRunStatus } from './entities/evaluation-run.entity';
import { EvaluationResultEntity } from './entities/evaluation-result.entity';
import { EvaluationService } from './evaluation.service';
import { EvaluationGateway } from './evaluation.gateway';
import { EvaluationSidecarClient, SidecarBatchItem } from './evaluation-sidecar.client';
import { TokenTrackerService } from '../../platform/llm/token-tracker.service';
import { LlmProvider, LlmActionType, LlmCallStatus } from '../../platform/llm/entities/token-usage.entity';
import { TestCasesService } from '../../workspace/test-cases/test-cases.service';
import { NotificationsService } from '../../platform/notifications/notifications.service';
import { NotificationType } from '../../platform/notifications/entities/notification.entity';

interface EvaluationJobData {
  runId: string;
  testCaseIds: string[];
  metricSet: string;
}

@Processor('evaluation', {
  concurrency: 1,
})
export class EvaluationWorkerProcessor extends WorkerHost {
  private readonly logger = new Logger(EvaluationWorkerProcessor.name);

  constructor(
    @InjectRepository(EvaluationRun)
    private readonly evaluationRunRepository: Repository<EvaluationRun>,
    @InjectRepository(EvaluationResultEntity)
    private readonly evaluationResultRepository: Repository<EvaluationResultEntity>,
    @InjectRepository(TestCase)
    private readonly testCaseRepository: Repository<TestCase>,
    @InjectRepository(TestStep)
    private readonly testStepRepository: Repository<TestStep>,
    @InjectRepository(JiraTicket)
    private readonly jiraTicketRepository: Repository<JiraTicket>,
    private readonly evaluationService: EvaluationService,
    private readonly evaluationGateway: EvaluationGateway,
    private readonly evaluationSidecarClient: EvaluationSidecarClient,
    private readonly tokenTracker: TokenTrackerService,
    private readonly testCasesService: TestCasesService,
    private readonly notificationsService: NotificationsService,
  ) {
    super();
  }

  async process(job: Job<EvaluationJobData>): Promise<void> {
    const { runId, testCaseIds, metricSet } = job.data;
    const run = await this.evaluationRunRepository.findOne({ where: { id: runId } });
    if (!run) {
      throw new Error(`Evaluation run ${runId} not found`);
    }

    await this.evaluationRunRepository.update(runId, {
      status: EvaluationRunStatus.PROCESSING,
      startedAt: new Date(),
      errorMessage: null,
    });
    this.evaluationGateway.emitProgress({ runId, completed: 0, total: testCaseIds.length });

    try {
      const testCases = await this.testCaseRepository.find({ where: { id: In(testCaseIds) } });
      const steps = await this.testStepRepository.find({
        where: { testCaseId: In(testCaseIds) },
        order: { stepNumber: 'ASC' },
      });
      const tickets = await this.jiraTicketRepository.find({
        where: { id: In(testCases.map((testCase) => testCase.ticketId)) },
      });

      const stepMap = new Map<string, TestStep[]>();
      for (const step of steps) {
        const existing = stepMap.get(step.testCaseId) ?? [];
        existing.push(step);
        stepMap.set(step.testCaseId, existing);
      }

      const ticketMap = new Map<string, JiraTicket>();
      for (const ticket of tickets) {
        ticketMap.set(ticket.id, ticket);
      }

      const items: SidecarBatchItem[] = testCases.map((testCase) => {
        const ticket = ticketMap.get(testCase.ticketId);
        const testCaseSteps = stepMap.get(testCase.id) ?? [];

        return {
          test_case: {
            test_case_id: testCase.testCaseId,
            title: testCase.title,
            expected_result: testCaseSteps[testCaseSteps.length - 1]?.expectedResult ?? null,
            module: testCase.module,
            type: testCase.type,
            priority: testCase.priority,
            tags: testCase.tags ?? [],
            steps: testCaseSteps.map((step) => ({
              step: step.stepNumber,
              action: step.action,
              data: step.inputData,
              expected_result: step.expectedResult,
            })),
          },
          requirement_text: [ticket?.summary ?? '', ticket?.description ?? ''].filter(Boolean).join('\n\n'),
          acceptance_criteria: ticket?.acceptanceCriteria ?? [],
          jira_description: ticket?.description ?? '',
        };
      });

      const metricNames = this.evaluationService.getMetricNames(metricSet);
      const sidecarResponse = await this.evaluationSidecarClient.evaluateBatch(items, metricNames);

      const newResults = sidecarResponse.results.map((result) => {
        const matchingTestCase = testCases.find((candidate) => String(candidate.testCaseId) === String(result.test_case_id));
        return this.evaluationResultRepository.create({
          runId,
          testCaseId: matchingTestCase?.id ?? '',
          testCaseRef: String(result.test_case_id),
          title: matchingTestCase?.title ?? null,
          metrics: result.metrics,
          overallScore: result.overall_score.toFixed(4),
          passed: result.passed,
          costEuro: result.cost_euro.toFixed(6),
          evalDurationMs: result.eval_duration_ms,
          modelUsed: result.model_used,
          promptTokens: result.prompt_tokens,
          completionTokens: result.completion_tokens,
        });
      });

      const persistedResults = await this.evaluationResultRepository.manager.transaction(async (em) => {
        await em.delete(EvaluationResultEntity, { runId });
        return em.save(EvaluationResultEntity, newResults);
      });

      // Route each test case by DeepEval score
      for (const result of persistedResults) {
        const testCase = testCases.find((tc) => tc.id === result.testCaseId);

        // Skip auto-routing for test cases no longer in pending_review (already approved/rejected/archived)
        if (testCase?.status !== TestCaseStatus.PENDING_REVIEW) {
          this.logger.log(`Skipping auto-routing for ${result.testCaseRef} — current status: ${testCase?.status}`);
          continue;
        }

        const score = Number(result.overallScore);
        const scorePercent = Math.round(score * 100);
        if (score >= 0.80) {
          await this.testCasesService.approve(result.testCaseId, 'system');
          this.logger.log(`Auto-approved ${result.testCaseRef} (score ${scorePercent}%)`);
        } else if (score < 0.50) {
          await this.testCasesService.reject(
            result.testCaseId,
            { reason: `Auto-rejected: DeepEval score ${scorePercent}% below 50% threshold` },
            'system',
          );
          this.logger.log(`Auto-rejected ${result.testCaseRef} (score ${scorePercent}%)`);
        } else {
          // 0.50–0.79: stays PENDING_REVIEW — surfaces in human ReviewQueue
          if (testCase.createdBy) {
            await this.notificationsService.send(
              testCase.createdBy,
              NotificationType.APPROVAL_NEEDED,
              `[${testCase.traceabilityLink || 'N/A'}] Manual Review Required`,
              `Test case ${result.testCaseRef} requires review (score ${scorePercent}%)`,
              { testCaseId: result.testCaseId, score },
            );
          }
          this.logger.log(`Flagged ${result.testCaseRef} for human review (score ${scorePercent}%)`);
        }
      }

      // Record aggregate token usage to central token_usage table
      if (run.requestedBy) {
        const totalPromptTokens = sidecarResponse.results.reduce((sum, r) => sum + (r.prompt_tokens || 0), 0);
        const totalCompletionTokens = sidecarResponse.results.reduce((sum, r) => sum + (r.completion_tokens || 0), 0);
        const modelName = sidecarResponse.metadata.model || 'unknown';
        const provider = this.inferProvider(modelName);
        await this.tokenTracker.record({
          userId: run.requestedBy,
          provider,
          model: modelName,
          actionType: LlmActionType.TEST_CASE_EVALUATION,
          inputTokens: totalPromptTokens,
          outputTokens: totalCompletionTokens,
          costEuro: sidecarResponse.cost_euro,
          latencyMs: sidecarResponse.total_duration_ms,
          status: LlmCallStatus.SUCCESS,
        });
      }

      const passedCount = sidecarResponse.results.filter((result) => result.passed).length;
      const failedCount = sidecarResponse.results.length - passedCount;
      const averageScore = sidecarResponse.results.length
        ? sidecarResponse.results.reduce((sum, result) => sum + result.overall_score, 0) / sidecarResponse.results.length
        : 0;

      await this.evaluationRunRepository.update(runId, {
        status: EvaluationRunStatus.COMPLETED,
        passedCount,
        failedCount,
        averageScore: averageScore.toFixed(4),
        actualCostEuro: sidecarResponse.cost_euro.toFixed(6),
        completedAt: new Date(),
      });

      this.evaluationGateway.emitProgress({ runId, completed: testCaseIds.length, total: testCaseIds.length });
      this.evaluationGateway.emitCompleted({
        runId,
        averageScore: Number(averageScore.toFixed(4)),
        passedCount,
        failedCount,
        actualCostEuro: sidecarResponse.cost_euro,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown evaluation error';
      this.logger.error(`Evaluation run failed ${runId}: ${message}`);
      await this.evaluationRunRepository.update(runId, {
        status: EvaluationRunStatus.FAILED,
        errorMessage: message,
        completedAt: new Date(),
      });
      this.evaluationGateway.emitFailed({
        runId,
        error: message,
        failedAt: new Date().toISOString(),
      });
      throw error;
    }
  }

  private inferProvider(model: string): LlmProvider {
    const m = model.toLowerCase();
    if (m.startsWith('gpt') || m.startsWith('o1') || m.startsWith('o3')) return LlmProvider.OPENAI;
    if (m.startsWith('gemini')) return LlmProvider.GEMINI;
    if (m.startsWith('llama') || m.startsWith('mixtral') || m.startsWith('gemma')) return LlmProvider.GROQ;
    return LlmProvider.OPENAI;
  }
}
