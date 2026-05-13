import { Injectable, Logger } from '@nestjs/common';
import { GeneratorService } from '../../generator/generator.service';
import { LangfuseService } from '../../../../infrastructure/langfuse/langfuse.service';
import type { RequirementState } from '../requirement-state.interface';

@Injectable()
export class GenerateNode {
  private readonly logger = new Logger(GenerateNode.name);

  constructor(
    private readonly generatorService: GeneratorService,
    private readonly langfuse: LangfuseService,
  ) {}

  async execute(state: RequirementState): Promise<Partial<RequirementState>> {
    const spanId = this.langfuse.span({
      name: 'generate_node',
      traceId: state.langfuseTraceId ?? 'no-trace',
      input: { jiraTicketId: state.jiraTicketId },
    });

    let caughtError: Error | undefined;
    try {
      // Determine priority from score
      const priority = (state.scoringResult?.score ?? 0) >= 80 ? 'high' : 'normal';

      const { jobs } = await this.generatorService.queueGeneration(
        {
          ticketIds: [state.jiraTicketId],
          options: {
            testCaseTypes: ['positive', 'negative', 'boundary', 'edge_case'],
            priority,
          },
        },
        state.userId,
        state.userRole,
      );

      const jobId = jobs?.[0]?.id ?? 'unknown';

      this.langfuse.event(state.langfuseTraceId ?? 'no-trace', 'generation_queued', {
        jobId,
        priority,
      });

      this.logger.log(`Generation queued for ${state.jiraTicketId}, jobId=${jobId}`);
      return { generationJobId: String(jobId) };
    } catch (err: any) {
      caughtError = err;
      this.logger.error(`Generate node failed: ${err.message}`);
      return {
        errors: [...state.errors, `Generation failed: ${err.message}`],
        lastError: err.message,
      };
    } finally {
      this.langfuse.endSpan(spanId, caughtError
        ? { level: 'ERROR', statusMessage: caughtError.message }
        : undefined,
      );
    }
  }
}
