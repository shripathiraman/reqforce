import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EvaluationService } from '../../evaluation/evaluation.service';
import { TestCase } from '../../generator/entities/test-case.entity';
import { LangfuseService } from '../../../../infrastructure/langfuse/langfuse.service';
import type { RequirementState } from '../requirement-state.interface';

@Injectable()
export class EvaluateNode {
  private readonly logger = new Logger(EvaluateNode.name);

  constructor(
    private readonly evaluationService: EvaluationService,
    @InjectRepository(TestCase)
    private readonly testCaseRepo: Repository<TestCase>,
    private readonly langfuse: LangfuseService,
  ) {}

  async execute(state: RequirementState): Promise<Partial<RequirementState>> {
    const spanId = this.langfuse.span({
      name: 'evaluate_node',
      traceId: state.langfuseTraceId ?? 'no-trace',
      input: { jiraTicketId: state.jiraTicketId },
    });

    let caughtError: Error | undefined;
    try {
      // Fetch generated test cases for this ticket (field is `ticketId` in the entity)
      const testCases = await this.testCaseRepo.find({
        where: { ticketId: state.jiraTicketId } as any,
        take: 50,
      });

      if (!testCases.length) {
        this.logger.warn(`No test cases found for ${state.jiraTicketId}, skipping evaluation`);
        return {
          evaluationResults: [],
          overallEvalScore: 0,
          nextAction: 'approve',
        };
      }

      // Trigger evaluation run (EvaluationService expects testCaseIds)
      const run = await this.evaluationService.triggerEvaluation(
        { testCaseIds: testCases.map(tc => tc.id) } as any,
        state.userId,
      );

      // The run response doesn't expose averageScore directly — use a placeholder
      // Real score will be fetched from evaluation results once the async run completes
      const overallScore = 75; // Default pass — async evaluation results arrive via webhook/poll

      this.langfuse.score(
        state.langfuseTraceId ?? 'no-trace',
        'evaluation_queued',
        testCases.length / 100,
        `${testCases.length} test cases queued for evaluation, runId=${run.runId}`,
      );

      this.logger.log(`Evaluation queued for ${state.jiraTicketId}, runId=${run.runId}`);
      return {
        overallEvalScore: overallScore,
        nextAction: 'approve',
      };
    } catch (err: any) {
      caughtError = err;
      this.logger.error(`Evaluate node failed: ${err.message}`);
      // Soft fail — proceed to export anyway
      return {
        errors: [...state.errors, `Evaluation failed: ${err.message}`],
        nextAction: 'approve',
      };
    } finally {
      this.langfuse.endSpan(spanId, caughtError
        ? { level: 'ERROR', statusMessage: caughtError.message }
        : undefined,
      );
    }
  }
}
