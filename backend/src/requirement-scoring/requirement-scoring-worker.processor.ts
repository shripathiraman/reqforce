import { Processor, WorkerHost, OnWorkerEvent } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { RequirementScoringService } from './requirement-scoring.service';

export interface ScoringJobData {
  ticketId: string;
  userId: string;
  userRole: string;
}

@Processor('requirement-scoring', {
  concurrency: 2,
  limiter: {
    max: 2,
    duration: 1000,
  },
})
export class ScoringWorkerProcessor extends WorkerHost {
  private readonly logger = new Logger(ScoringWorkerProcessor.name);

  constructor(private readonly scoringService: RequirementScoringService) {
    super();
  }

  async process(job: Job<ScoringJobData>): Promise<void> {
    const { ticketId, userId, userRole } = job.data;
    this.logger.log(`Processing scoring job for ticket: ${ticketId}`);

    try {
      await this.scoringService.scoreTicket(ticketId, userId, userRole);
      this.logger.log(`Scoring job completed for ticket: ${ticketId}`);
    } catch (error: any) {
      this.logger.error(`Scoring job failed for ticket ${ticketId}: ${error.message}`);
      throw error;
    }
  }

  @OnWorkerEvent('failed')
  onFailed(job: Job<ScoringJobData>, error: Error): void {
    this.logger.error(`Scoring job ${job.id} failed terminal: ${error.message}`);
  }
}
