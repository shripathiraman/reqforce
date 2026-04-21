import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { GenerationJob, GenerationJobStatus } from './entities/generation-job.entity';
import { TestCase } from './entities/test-case.entity';
import { JiraService } from '../jira/jira.service';
import { JiraTicket, JiraTicketStatus } from '../jira/entities/jira-ticket.entity';
import { QueueGenerationDto } from './dto/queue-generation.dto';
import { GenerationFilterDto } from './dto/generation-filter.dto';
import { GenerationJobData } from './generator-worker.processor';
import { ParserService } from '../parser/parser.service';

/**
 * Generator Service
 *
 * Manages the test case generation lifecycle (per backend.md Section 3.4, 4.2):
 * - Creates BullMQ jobs for approved tickets
 * - Tracks job queue status
 * - Supports cancel and retry operations
 */
@Injectable()
export class GeneratorService {
  private readonly logger = new Logger(GeneratorService.name);

  constructor(
    @InjectRepository(GenerationJob)
    private readonly jobRepository: Repository<GenerationJob>,
    @InjectRepository(TestCase)
    private readonly testCaseRepository: Repository<TestCase>,
    @InjectRepository(JiraTicket)
    private readonly ticketRepository: Repository<JiraTicket>,
    @InjectQueue('generation')
    private readonly generationQueue: Queue,
    @Inject(forwardRef(() => JiraService))
    private readonly jiraService: JiraService,
    @Inject(forwardRef(() => ParserService))
    private readonly parserService: ParserService,
  ) {}

  /**
   * Queue tickets for test case generation.
   * Creates one BullMQ job per ticket.
   */
  async queueGeneration(
    dto: QueueGenerationDto,
    userId: string,
    userRole: string,
  ) {
    const jobs: any[] = [];

    for (const ticketId of dto.ticketIds) {
      let ticket = await this.jiraService.getTicketById(ticketId);

      // Create generation job record immediately to track the attempt
      const genJob = this.jobRepository.create({
        ticketId: ticket.id,
        userId,
        status: GenerationJobStatus.QUEUED,
        options: dto.options || {},
        progress: { stage: 'queued', progress: 0 },
      });

      const savedJob = await this.jobRepository.save(genJob);

      // Auto-Parse if not already parsed
      if (!ticket.parsedFields) {
        this.logger.log(`Ticket ${ticket.jiraKey} not parsed. Triggering auto-parse...`);
        
        try {
          // Update job status to indicate auto-parsing
          savedJob.status = GenerationJobStatus.PROCESSING;
          savedJob.progress = { stage: 'auto-parsing', progress: 0 };
          await this.jobRepository.save(savedJob);

          await this.parserService.parseTicket(ticket, userId, userRole);
          
          // Refresh ticket data after parsing
          ticket = await this.jiraService.getTicketById(ticketId);
          
          if (!ticket.parsedFields) {
            throw new Error('Auto-parsing failed to populate requirement fields.');
          }

          // Reset status to queued for the worker
          savedJob.status = GenerationJobStatus.QUEUED;
          savedJob.progress = { stage: 'queued', progress: 0 };
          await this.jobRepository.save(savedJob);
        } catch (error: any) {
          savedJob.status = GenerationJobStatus.FAILED;
          savedJob.errorMessage = `Auto-parsing failed for ${ticket.jiraKey}: ${error.message}`;
          savedJob.completedAt = new Date();
          await this.jobRepository.save(savedJob);

          throw new BadRequestException(savedJob.errorMessage);
        }
      }

      // Build job data for the worker
      const jobData: GenerationJobData = {
        ticketId: ticket.id,
        ticketKey: ticket.jiraKey,
        parsedFields: {
          storyId: ticket.parsedFields.storyId || ticket.jiraKey,
          title: ticket.parsedFields.title || ticket.summary,
          module: ticket.parsedFields.module || 'Unknown',
          description: ticket.parsedFields.description || ticket.description || '',
          acceptanceCriteria: ticket.parsedFields.acceptanceCriteria || ticket.acceptanceCriteria || [],
        },
        userId,
        userRole,
        generationJobId: savedJob.id,
        options: dto.options,
      };

      const bullJob = await this.generationQueue.add(
        `generate-${ticket.jiraKey}`,
        jobData,
        {
          priority: dto.options?.priority === 'high' ? 1 : 2,
          attempts: 3,
          backoff: {
            type: 'exponential',
            delay: 1000,
          },
          removeOnComplete: {
            age: 86400, // 24 hours
          },
          removeOnFail: {
            age: 604800, // 7 days
          },
        },
      );

      // ── Update ticket status → GENERATION_QUEUED ──────────
      await this.ticketRepository.update(ticket.id, {
        status: JiraTicketStatus.GENERATION_QUEUED,
      });

      jobs.push({
        jobId: savedJob.id,
        ticketId: ticket.id,
        ticketKey: ticket.jiraKey,
        status: 'queued',
        queuedAt: savedJob.createdAt,
        bullJobId: bullJob.id,
      });

      this.logger.log(`Job queued for ${ticket.jiraKey}: ${savedJob.id}`);
    }

    return { jobs };
  }

  async queueGenerationBatch(
    dto: QueueGenerationDto,
    userId: string,
    userRole: string,
  ): Promise<{ queued: number; jobIds: string[] }> {
    const result = await this.queueGeneration(dto, userId, userRole);
    return {
      queued: result.jobs.length,
      jobIds: result.jobs.map((job) => job.jobId),
    };
  }

  /**
   * List generation queue with filters.
   * JOINs jira_tickets to include ticketKey and ticketSummary.
   */
  async getQueue(filters: GenerationFilterDto) {
    const qb = this.jobRepository.createQueryBuilder('j');

    if (filters.status) {
      qb.andWhere('j.status = :status', { status: filters.status });
    }

    if (filters.search) {
      const search = `%${filters.search}%`;
      qb.leftJoin('jira_tickets', 't', 't.id = j.ticket_id')
        .andWhere('(t.jira_key ILIKE :search OR t.summary ILIKE :search)', { search });
    }

    const page = filters.page || 1;
    const pageSize = filters.pageSize || 20;

    qb.orderBy('j.created_at', 'DESC')
      .skip((page - 1) * pageSize)
      .take(pageSize);

    const [jobs, total] = await qb.getManyAndCount();

    // Fetch ticket keys/summaries for these jobs
    const ticketIds = [...new Set(jobs.map(j => j.ticketId))];
    let ticketMap: Record<string, { key: string; summary: string }> = {};

    if (ticketIds.length > 0) {
      const tickets = await this.jobRepository.manager.query(
        `SELECT id, jira_key, summary FROM jira_tickets WHERE id = ANY($1)`,
        [ticketIds],
      );
      for (const t of tickets) {
        ticketMap[t.id] = { key: t.jira_key, summary: t.summary };
      }
    }

    const data = jobs.map(job => ({
      ...job,
      ticketKey: ticketMap[job.ticketId]?.key || null,
      ticketSummary: ticketMap[job.ticketId]?.summary || null,
    }));

    return {
      data,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    };
  }

  /**
   * Get queue summary stats.
   */
  async getQueueStats() {
    const totalJobs = await this.jobRepository.count();

    const completedJobs = await this.jobRepository.count({
      where: { status: GenerationJobStatus.COMPLETED },
    });

    const activeJobs = await this.jobRepository
      .createQueryBuilder('j')
      .where('j.status IN (:...statuses)', {
        statuses: [GenerationJobStatus.QUEUED, GenerationJobStatus.PROCESSING],
      })
      .getCount();

    const successRate = totalJobs > 0 ? (completedJobs / totalJobs) * 100 : 0;

    // Aggregate cost from test_cases linked to generation jobs
    const costResult = await this.testCaseRepository
      .createQueryBuilder('tc')
      .select('COALESCE(SUM(tc.generation_cost), 0)', 'totalCost')
      .where('tc.generation_job_id IS NOT NULL')
      .getRawOne();

    return {
      totalJobs,
      successRate: Math.round(successRate * 10) / 10,
      activeJobs,
      totalCost: parseFloat(costResult?.totalCost || '0'),
    };
  }

  /**
   * Get a specific job's status and progress, including ticket info.
   */
  async getJobStatus(jobId: string) {
    const job = await this.jobRepository.findOne({ where: { id: jobId } });
    if (!job) {
      throw new NotFoundException(`Job ${jobId} not found`);
    }

    // Fetch ticket info
    const tickets = await this.jobRepository.manager.query(
      `SELECT jira_key, summary FROM jira_tickets WHERE id = $1 LIMIT 1`,
      [job.ticketId],
    );

    return {
      ...job,
      ticketKey: tickets[0]?.jira_key || null,
      ticketSummary: tickets[0]?.summary || null,
    };
  }

  /**
   * Cancel a queued or in-progress job.
   */
  async cancelJob(jobId: string): Promise<void> {
    const job = await this.jobRepository.findOne({ where: { id: jobId } });
    if (!job) {
      throw new NotFoundException(`Job ${jobId} not found`);
    }

    if (
      job.status !== GenerationJobStatus.QUEUED &&
      job.status !== GenerationJobStatus.PROCESSING
    ) {
      throw new BadRequestException(`Cannot cancel job with status: ${job.status}`);
    }

    job.status = GenerationJobStatus.CANCELLED;
    job.completedAt = new Date();
    await this.jobRepository.save(job);

    this.logger.log(`Job cancelled: ${jobId}`);
  }

  /**
   * Retry a failed job.
   */
  async retryJob(
    jobId: string,
    userId: string,
    userRole: string,
  ): Promise<void> {
    const job = await this.jobRepository.findOne({ where: { id: jobId } });
    if (!job) {
      throw new NotFoundException(`Job ${jobId} not found`);
    }

    if (job.status !== GenerationJobStatus.FAILED) {
      throw new BadRequestException(`Can only retry failed jobs. Current status: ${job.status}`);
    }

    // Reset job status
    job.status = GenerationJobStatus.QUEUED;
    job.retryCount += 1;
    job.errorMessage = null;
    job.progress = { stage: 'queued', progress: 0 };
    job.completedAt = null;
    await this.jobRepository.save(job);

    // Fetch ticket for re-queuing
    const ticket = await this.jiraService.getTicketById(job.ticketId);

    const jobData: GenerationJobData = {
      ticketId: ticket.id,
      ticketKey: ticket.jiraKey,
      parsedFields: ticket.parsedFields as any,
      userId,
      userRole,
      generationJobId: job.id,
    };

    await this.generationQueue.add(`retry-${ticket.jiraKey}`, jobData, {
      priority: 1,
      attempts: 2,
      backoff: { type: 'exponential', delay: 1000 },
    });

    this.logger.log(`Job retried: ${jobId} (attempt ${job.retryCount})`);
  }
}
