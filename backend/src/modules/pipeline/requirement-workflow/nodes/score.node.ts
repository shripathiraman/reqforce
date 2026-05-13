import { Injectable, Logger } from '@nestjs/common';
import { RequirementScoringService } from '../../requirement-scoring/requirement-scoring.service';
import { LangfuseService } from '../../../../infrastructure/langfuse/langfuse.service';
import type { RequirementState, WorkflowAction } from '../requirement-state.interface';

@Injectable()
export class ScoreNode {
  private readonly logger = new Logger(ScoreNode.name);

  constructor(
    private readonly scoringService: RequirementScoringService,
    private readonly langfuse: LangfuseService,
  ) {}

  async execute(state: RequirementState): Promise<Partial<RequirementState>> {
    if (!state.extractedFields) {
      return {
        errors: [...state.errors, 'ScoreNode: extractedFields is missing'],
        nextAction: 'reject',
      };
    }

    const spanId = this.langfuse.span({
      name: 'score_node',
      traceId: state.langfuseTraceId ?? 'no-trace',
      input: { jiraTicketId: state.jiraTicketId },
    });

    let caughtError: Error | undefined;
    try {
      // Delegate to the existing hybrid scoring service
      const result = await this.scoringService.scoreTicket(
        state.jiraTicketId,
        state.userId,
        state.userRole,
        state.langfuseTraceId ?? undefined,
      );

      const scorePct = result.requirementScorePct ?? 0;

      // Determine routing based on score
      let nextAction: WorkflowAction = 'reject';
      if (scorePct >= 80) {
        nextAction = 'approve';
      } else if (scorePct >= 60) {
        nextAction = 'hitl';
      }

      const scoringResult = {
        score: scorePct,
        rulesScore: (result.requirementEvaluation as any)?.rulesScore ?? 0,
        llmAdjustment: (result.requirementEvaluation as any)?.llmAdjustment ?? 0,
        reasoning: (result.requirementEvaluation as any)?.llmAnalysis ?? '',
        appliedRules: [],
        improvements: (result.requirementEvaluation as any)?.improvements ?? [],
        improvementStrategy: (result.requirementEvaluation as any)?.improvementStrategy ?? 'QUICK_FIX',
        langfuseTraceId: state.langfuseTraceId,
      };

      // Log score to Langfuse
      this.langfuse.score(
        state.langfuseTraceId ?? 'no-trace',
        'requirement_score',
        scorePct / 100,
        `${nextAction}: ${scorePct}%`,
      );

      this.langfuse.event(state.langfuseTraceId ?? 'no-trace', 'score_complete', {
        score: scorePct,
        nextAction,
      });

      this.logger.log(`Score complete: ${state.jiraTicketId} → ${scorePct}% → ${nextAction}`);
      return { scoringResult, nextAction };
    } catch (err: any) {
      caughtError = err;
      this.logger.error(`Score node failed: ${err.message}`);
      return {
        errors: [...state.errors, `Scoring failed: ${err.message}`],
        lastError: err.message,
        nextAction: 'hitl', // Route to HITL on score failure rather than hard reject
      };
    } finally {
      this.langfuse.endSpan(spanId, caughtError
        ? { level: 'ERROR', statusMessage: caughtError.message }
        : undefined,
      );
    }
  }
}
