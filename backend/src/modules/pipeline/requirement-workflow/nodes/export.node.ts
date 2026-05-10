import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TestCase } from '../../generator/entities/test-case.entity';
import { LangfuseService } from '../../../../infrastructure/langfuse/langfuse.service';
import type { RequirementState } from '../requirement-state.interface';

@Injectable()
export class ExportNode {
  private readonly logger = new Logger(ExportNode.name);

  constructor(
    @InjectRepository(TestCase)
    private readonly testCaseRepo: Repository<TestCase>,
    private readonly langfuse: LangfuseService,
  ) {}

  async execute(state: RequirementState): Promise<Partial<RequirementState>> {
    const spanId = this.langfuse.span({
      name: 'export_node',
      traceId: state.langfuseTraceId ?? 'no-trace',
      input: { jiraTicketId: state.jiraTicketId },
    });

    try {
      const testCases = await this.testCaseRepo.find({
        where: { ticketId: state.jiraTicketId } as any,
        take: 50,
      });

      this.langfuse.event(state.langfuseTraceId ?? 'no-trace', 'export_complete', {
        testCaseCount: testCases.length,
        jiraTicketId: state.jiraTicketId,
      });

      this.logger.log(`Export complete: ${state.jiraTicketId}, ${testCases.length} test cases ready`);
      return {
        exportStatus: 'success',
      };
    } catch (err: any) {
      this.logger.error(`Export node failed: ${err.message}`);
      this.langfuse.endSpan(spanId, { level: 'ERROR', statusMessage: err.message });
      return {
        exportStatus: 'failed',
        errors: [...state.errors, `Export failed: ${err.message}`],
        lastError: err.message,
      };
    } finally {
      this.langfuse.endSpan(spanId);
    }
  }
}
