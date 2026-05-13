import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JiraTicket } from '../../jira/entities/jira-ticket.entity';
import { ParserService } from '../../parser/parser.service';
import { LangfuseService } from '../../../../infrastructure/langfuse/langfuse.service';
import type { RequirementState, ParsedRequirement } from '../requirement-state.interface';

@Injectable()
export class ParseNode {
  private readonly logger = new Logger(ParseNode.name);

  constructor(
    @InjectRepository(JiraTicket)
    private readonly ticketRepo: Repository<JiraTicket>,
    private readonly parserService: ParserService,
    private readonly langfuse: LangfuseService,
  ) {}

  async execute(state: RequirementState): Promise<Partial<RequirementState>> {
    if (!state.rawRequirement) {
      return {
        errors: [...state.errors, 'ParseNode: rawRequirement is missing'],
        nextAction: 'reject',
      };
    }

    const spanId = this.langfuse.span({
      name: 'parse_node',
      traceId: state.langfuseTraceId ?? 'no-trace',
      input: { jiraTicketId: state.jiraTicketId },
    });

    let caughtError: Error | undefined;
    try {
      // Fetch the full ticket entity for the parser service
      const ticket = await this.ticketRepo.findOne({
        where: { id: state.jiraTicketId },
      });

      if (!ticket) {
        throw new Error(`Ticket ${state.jiraTicketId} not found`);
      }

      // Delegate to the centralized ParserService
      // This uses Set A prompts (XML-based) and handles Langfuse tracing internally
      const parsedDto = await this.parserService.parseTicket(
        ticket,
        state.userId,
        state.userRole,
        state.langfuseTraceId ?? undefined,
        true, // skipScoringTrigger: the workflow handles scoring in the next node
      );

      const parsed: ParsedRequirement = {
        title: parsedDto.title,
        description: parsedDto.description,
        acceptanceCriteria: parsedDto.acceptanceCriteria,
        preconditions: parsedDto.preconditions,
        constraints: parsedDto.constraints,
        priority: parsedDto.priority,
        module: parsedDto.module,
        rawJiraKey: ticket.jiraKey,
      };

      this.logger.log(`Parse complete via ParserService: ${state.jiraTicketId}`);
      return { extractedFields: parsed };
    } catch (err: any) {
      caughtError = err;
      this.logger.error(`Parse node failed: ${err.message}`);
      
      // Soft fallback — use raw data rather than blocking the pipeline
      return {
        extractedFields: {
          title: state.rawRequirement.summary,
          description: state.rawRequirement.description ?? '',
          acceptanceCriteria: state.rawRequirement.acceptanceCriteria ?? [],
          priority: state.rawRequirement.priority ?? 'Medium',
          module: state.rawRequirement.module ?? 'General',
        },
        errors: [...state.errors, `Parse failed (using raw): ${err.message}`],
      };
    } finally {
      this.langfuse.endSpan(spanId, caughtError
        ? { level: 'ERROR', statusMessage: caughtError.message }
        : undefined,
      );
    }
  }
}
