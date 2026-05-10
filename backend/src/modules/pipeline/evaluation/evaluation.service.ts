import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectQueue } from '@nestjs/bullmq';
import { InjectRepository } from '@nestjs/typeorm';
import { Queue } from 'bullmq';
import { In, Repository } from 'typeorm';
import { TestCase } from '../generator/entities/test-case.entity';
import { EvaluationRun, EvaluationRunStatus } from './entities/evaluation-run.entity';
import { EvaluationResultEntity } from './entities/evaluation-result.entity';
import { TriggerEvaluationDto, EvaluationMetricSet, EvaluationPriority } from './dto/trigger-evaluation.dto';
import { EvaluationGateway } from './evaluation.gateway';

@Injectable()
export class EvaluationService {
  private readonly logger = new Logger(EvaluationService.name);

  constructor(
    @InjectRepository(TestCase)
    private readonly testCaseRepository: Repository<TestCase>,
    @InjectRepository(EvaluationRun)
    private readonly evaluationRunRepository: Repository<EvaluationRun>,
    @InjectRepository(EvaluationResultEntity)
    private readonly evaluationResultRepository: Repository<EvaluationResultEntity>,
    @InjectQueue('evaluation')
    private readonly evaluationQueue: Queue,
    private readonly evaluationGateway: EvaluationGateway,
  ) {}

  async triggerEvaluation(dto: TriggerEvaluationDto, requestedBy: string | null) {
    const uniqueIds = [...new Set(dto.testCaseIds)];
    const testCases = await this.testCaseRepository.find({ where: { id: In(uniqueIds) } });
    if (testCases.length !== uniqueIds.length) {
      throw new BadRequestException('One or more test case IDs are invalid');
    }

    const estimatedCost = Number((uniqueIds.length * 0.003).toFixed(6));
    const run = this.evaluationRunRepository.create({
      status: EvaluationRunStatus.QUEUED,
      metricSet: dto.metricSet,
      testCaseCount: uniqueIds.length,
      estimatedCostEuro: estimatedCost.toFixed(6),
      actualCostEuro: '0',
      requestedBy,
    });
    const savedRun = await this.evaluationRunRepository.save(run);

    await this.evaluationQueue.add(
      'evaluate-run',
      {
        runId: savedRun.id,
        testCaseIds: uniqueIds,
        metricSet: dto.metricSet,
      },
      {
        priority: this.resolvePriority(dto.priority),
        removeOnComplete: { age: 86400 },
        removeOnFail: { age: 604800 },
      },
    );

    this.evaluationGateway.emitQueued({
      runId: savedRun.id,
      testCaseCount: savedRun.testCaseCount,
    });

    return {
      runId: savedRun.id,
      testCaseCount: savedRun.testCaseCount,
      estimatedCostEuro: Number(savedRun.estimatedCostEuro),
      estimatedDurationSeconds: Math.max(10, savedRun.testCaseCount * 6),
      status: savedRun.status,
      metricSet: savedRun.metricSet,
    };
  }

  async getRun(runId: string) {
    const run = await this.evaluationRunRepository.findOne({ where: { id: runId } });
    if (!run) {
      throw new NotFoundException(`Evaluation run ${runId} not found`);
    }

    const results = await this.evaluationResultRepository.find({
      where: { runId },
      order: { createdAt: 'ASC' },
    });

    return {
      runId: run.id,
      status: run.status,
      startedAt: run.startedAt,
      completedAt: run.completedAt,
      metricSet: run.metricSet,
      testCaseCount: run.testCaseCount,
      passedCount: run.passedCount,
      failedCount: run.failedCount,
      averageScore: run.averageScore ? Number(run.averageScore) : null,
      actualCostEuro: Number(run.actualCostEuro),
      errorMessage: run.errorMessage,
      results: results.map((result) => ({
        testCaseId: result.testCaseId,
        testCaseRef: result.testCaseRef,
        title: result.title,
        overallScore: Number(result.overallScore),
        passed: result.passed,
        metrics: result.metrics,
        costEuro: Number(result.costEuro),
        evalDurationMs: result.evalDurationMs,
        modelUsed: result.modelUsed,
        evaluatedAt: result.createdAt,
      })),
    };
  }

  async getLatestResultForTestCase(testCaseId: string) {
    const result = await this.evaluationResultRepository.findOne({
      where: { testCaseId },
      order: { createdAt: 'DESC' },
    });

    if (!result) {
      return null;
    }

    return {
      testCaseId: result.testCaseId,
      runId: result.runId,
      overallScore: Number(result.overallScore),
      passed: result.passed,
      evaluatedAt: result.createdAt,
      metrics: result.metrics,
      costEuro: Number(result.costEuro),
      modelUsed: result.modelUsed,
    };
  }

  getMetricNames(metricSet: string): string[] {
    switch (metricSet) {
      case EvaluationMetricSet.FULL:
        return [
          'correctness',
          'completeness',
          'faithfulness',
          'relevancy',
          'structural_quality',
        ];
      case EvaluationMetricSet.LITE:
      default:
        return ['correctness', 'faithfulness'];
    }
  }

  @OnEvent('ticket.status.generated')
  async onTicketGenerated(payload: { ticketId: string; testCaseIds: string[]; userId: string }): Promise<void> {
    if (!payload.testCaseIds?.length) return;
    try {
      await this.triggerEvaluation(
        { testCaseIds: payload.testCaseIds, metricSet: EvaluationMetricSet.FULL, priority: EvaluationPriority.NORMAL },
        payload.userId,
      );
      this.logger.log(`Evaluation triggered for ${payload.testCaseIds.length} test case(s) on ticket ${payload.ticketId}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`Failed to trigger evaluation for ticket ${payload.ticketId}: ${message}`);
    }
  }

  private resolvePriority(priority: string): number {
    switch (priority) {
      case 'high':
        return 10;
      case 'low':
        return 1;
      default:
        return 5;
    }
  }
}
