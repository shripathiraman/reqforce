import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { GenerationJobStatus } from '../entities/generation-job.entity';

export class GenerationJobResponseDto {
  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440000' })
  id!: string;

  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440001' })
  ticketId!: string;

  @ApiPropertyOptional({ example: 'TES-1', description: 'Jira ticket key' })
  ticketKey?: string;

  @ApiPropertyOptional({ example: 'Consultant Dashboard My Inpatients', description: 'Jira ticket summary' })
  ticketSummary?: string;

  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440002' })
  userId!: string;

  @ApiProperty({ enum: GenerationJobStatus, example: GenerationJobStatus.PROCESSING })
  status!: GenerationJobStatus;

  @ApiPropertyOptional({
    example: { stage: 'generating', progress: 40, testCasesGenerated: 3, inputTokens: 1200, outputTokens: 3500, estimatedCostEur: 0.0042 },
    nullable: true,
    description: 'Real-time progress metadata including token usage and cost',
  })
  progress!: Record<string, any> | null;

  @ApiPropertyOptional({
    example: { testCaseTypes: ['positive', 'negative'], priority: 'normal' },
    nullable: true,
  })
  options!: Record<string, any> | null;

  @ApiPropertyOptional({ example: 'LLM rate limit exceeded', nullable: true })
  errorMessage!: string | null;

  @ApiProperty({ example: 0 })
  retryCount!: number;

  @ApiPropertyOptional({ example: '2026-04-16T15:00:00.000Z', nullable: true })
  startedAt!: Date | null;

  @ApiPropertyOptional({ example: '2026-04-16T15:05:00.000Z', nullable: true })
  completedAt!: Date | null;

  @ApiProperty({ example: '2026-04-16T14:59:00.000Z' })
  createdAt!: Date;
}

export class QueueGenerationResponseDto {
  @ApiProperty({ example: 'Jobs queued successfully' })
  message!: string;

  @ApiProperty({ example: 3, description: 'Number of jobs created' })
  jobCount!: number;

  @ApiProperty({ type: [GenerationJobResponseDto], description: 'Created generation jobs' })
  jobs!: GenerationJobResponseDto[];
}

export class PaginatedGenerationQueueResponseDto {
  @ApiProperty({ type: [GenerationJobResponseDto] })
  data!: GenerationJobResponseDto[];

  @ApiProperty({
    example: { page: 1, pageSize: 20, total: 42, totalPages: 3 },
  })
  pagination!: { page: number; pageSize: number; total: number; totalPages: number };
}

export class GenerationQueueStatsResponseDto {
  @ApiProperty({ example: 42, description: 'Total number of generation jobs' })
  totalJobs!: number;

  @ApiProperty({ example: 85.7, description: 'Percentage of completed jobs (success rate)' })
  successRate!: number;

  @ApiProperty({ example: 3, description: 'Number of active jobs (queued + processing)' })
  activeJobs!: number;

  @ApiProperty({ example: 1.2345, description: 'Total LLM cost in euros across all jobs' })
  totalCost!: number;
}

export class JobActionResponseDto {
  @ApiProperty({ example: 'Job cancelled successfully' })
  message!: string;
}

export class BatchGenerationResponseDto {
  @ApiProperty({ example: 5, description: 'Number of jobs queued' })
  queued!: number;

  @ApiProperty({ example: ['550e8400-e29b-41d4-a716-446655440000'] })
  jobIds!: string[];
}
