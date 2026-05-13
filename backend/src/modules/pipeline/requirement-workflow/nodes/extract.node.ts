import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JiraTicket } from '../../jira/entities/jira-ticket.entity';
import { LangfuseService } from '../../../../infrastructure/langfuse/langfuse.service';
import type { RequirementState } from '../requirement-state.interface';

@Injectable()
export class ExtractNode {
  private readonly logger = new Logger(ExtractNode.name);

  constructor(
    @InjectRepository(JiraTicket)
    private readonly ticketRepo: Repository<JiraTicket>,
    private readonly langfuse: LangfuseService,
  ) {}

  async execute(state: RequirementState): Promise<Partial<RequirementState>> {
    const spanId = this.langfuse.span({
      name: 'extract_node',
      traceId: state.langfuseTraceId ?? 'no-trace',
      input: { jiraTicketId: state.jiraTicketId },
    });

    let caughtError: Error | undefined;
    try {
      const ticket = await this.ticketRepo.findOne({
        where: { id: state.jiraTicketId },
      });

      if (!ticket) {
        return {
          errors: [...state.errors, `Ticket ${state.jiraTicketId} not found`],
          nextAction: 'reject',
        };
      }

      // DoR (Definition of Ready) validation
      const missingFields: string[] = [];
      if (!ticket.summary) missingFields.push('summary');
      if (!ticket.description) missingFields.push('description');
      if (!ticket.acceptanceCriteria?.length) missingFields.push('acceptanceCriteria');

      if (missingFields.length > 0) {
        this.logger.warn(`DoR check failed for ${ticket.jiraKey}: missing ${missingFields.join(', ')}`);
        this.langfuse.event(state.langfuseTraceId ?? 'no-trace', 'dor_check_failed', {
          jiraKey: ticket.jiraKey,
          missingFields,
        });
        return {
          errors: [...state.errors, `DoR check failed: missing ${missingFields.join(', ')}`],
          nextAction: 'reject',
        };
      }

      const rawRequirement = {
        summary: ticket.summary,
        description: ticket.description ?? '',
        acceptanceCriteria: ticket.acceptanceCriteria ?? [],
        priority: ticket.priority,
        issueType: ticket.issueType,
        module: ticket.module,
      };

      this.langfuse.event(state.langfuseTraceId ?? 'no-trace', 'extract_complete', {
        jiraKey: ticket.jiraKey,
        acCount: rawRequirement.acceptanceCriteria.length,
      });

      this.logger.log(`Extract complete for ${ticket.jiraKey}`);
      return { rawRequirement };
    } catch (err: any) {
      caughtError = err;
      this.logger.error(`Extract node failed: ${err.message}`);
      return {
        errors: [...state.errors, `Extract failed: ${err.message}`],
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
