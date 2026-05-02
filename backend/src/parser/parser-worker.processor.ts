import { Processor, WorkerHost, OnWorkerEvent } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { ParserService } from './parser.service';

export interface ParsingJobData {
  ticketId: string;
  userId: string;
  userRole: string;
}

@Processor('requirement-parsing', {
  concurrency: 2,
  limiter: {
    max: 2,
    duration: 1000,
  },
})
export class ParserWorkerProcessor extends WorkerHost {
  private readonly logger = new Logger(ParserWorkerProcessor.name);

  constructor(private readonly parserService: ParserService) {
    super();
  }

  async process(job: Job<ParsingJobData>): Promise<void> {
    const { ticketId, userId, userRole } = job.data;
    this.logger.log(`Processing parsing job for ticket: ${ticketId}`);

    try {
      // We need a ticket object, but parseTicket expects one. 
      // We can either fetch it here or modify parseTicket to take an ID.
      // ParserService already has jiraService injected, so let's fetch it.
      // Wait, ParserService.parseTicket is public and does exactly what we need.
      
      // Since we are in the worker, we use the service to do the heavy lifting.
      // We fetch the ticket first.
      const ticket = await (this.parserService as any).jiraService.getTicketById(ticketId);
      if (!ticket) {
        throw new Error(`Ticket ${ticketId} not found`);
      }

      await this.parserService.parseTicket(ticket, userId, userRole);
      this.logger.log(`Parsing job completed for ticket: ${ticket.jiraKey}`);
    } catch (error: any) {
      this.logger.error(`Parsing job failed for ticket ${ticketId}: ${error.message}`);
      throw error;
    }
  }

  @OnWorkerEvent('failed')
  onFailed(job: Job<ParsingJobData>, error: Error): void {
    this.logger.error(`Parsing job ${job.id} failed terminal: ${error.message}`);
  }
}
