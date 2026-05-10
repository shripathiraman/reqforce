import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  UseGuards,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiParam,
  ApiBody,
  ApiQuery,
} from '@nestjs/swagger';
import { GeneratorService } from './generator.service';
import { QueueGenerationDto } from './dto/queue-generation.dto';
import { GenerationFilterDto } from './dto/generation-filter.dto';
import {
  GenerationJobResponseDto,
  QueueGenerationResponseDto,
  PaginatedGenerationQueueResponseDto,
  GenerationQueueStatsResponseDto,
  JobActionResponseDto,
  BatchGenerationResponseDto,
} from './dto/generation-response.dto';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { Roles } from '../../../common/decorators/roles.decorator';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { AuditInterceptor } from '../../../infrastructure/audit/audit.interceptor';
import { UseInterceptors } from '@nestjs/common';

/**
 * Generator Controller
 *
 * REST endpoints for test case generation queue (per backend.md Section 3.4).
 */
@ApiTags('generation')
@ApiBearerAuth('bearer')
@Controller('generation')
@UseGuards(JwtAuthGuard, RolesGuard)
@UseInterceptors(AuditInterceptor)
export class GeneratorController {
  constructor(private readonly generatorService: GeneratorService) { }

  /**
   * POST /api/v1/generation/queue — Approve tickets for generation
   */
  @Post('queue')
  @Roles('admin', 'qa_lead', 'qa_tester')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Queue tickets for test case generation', description: 'Submits one or more parsed Jira tickets for AI-driven test case generation. Each ticket creates a separate BullMQ job. The generation prompt includes story description, acceptance criteria, and optional context. Requires admin, qa_lead, or qa_tester role.' })
  @ApiBody({ type: QueueGenerationDto })
  @ApiResponse({ status: 201, description: 'Jobs queued successfully', type: QueueGenerationResponseDto })
  @ApiResponse({ status: 400, description: 'Ticket not parsed or invalid' })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions' })
  async queueGeneration(
    @Body() dto: QueueGenerationDto,
    @CurrentUser() user: any,
  ) {
    return this.generatorService.queueGeneration(dto, user.sub, user.role);
  }

  @Post('batch')
  @Roles('admin', 'qa_lead', 'qa_tester')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Queue batch generation jobs', description: 'Queues generation jobs for all provided Jira ticket IDs and returns queued job IDs.' })
  @ApiBody({ type: QueueGenerationDto })
  @ApiResponse({ status: 201, description: 'Batch jobs queued', type: BatchGenerationResponseDto })
  @ApiResponse({ status: 400, description: 'Invalid ticket IDs or payload' })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions' })
  async queueBatchGeneration(
    @Body() dto: QueueGenerationDto,
    @CurrentUser() user: any,
  ) {
    return this.generatorService.queueGenerationBatch(dto, user.sub, user.role);
  }

  /**
   * GET /api/v1/generation/queue — List generation queue
   */
  @Get('queue')
  @ApiOperation({ summary: 'List generation queue (filterable by status, searchable)', description: 'Returns a paginated list of generation jobs. Filter by status, search by ticket key or summary. Jobs include ticket reference, progress, token usage, and cost metadata.' })
  @ApiResponse({ status: 200, description: 'Paginated generation queue', type: PaginatedGenerationQueueResponseDto })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  async getQueue(@Query() filters: GenerationFilterDto) {
    return this.generatorService.getQueue(filters);
  }

  /**
   * GET /api/v1/generation/queue/stats — Get queue summary stats
   */
  @Get('queue/stats')
  @ApiOperation({ summary: 'Get generation queue summary statistics', description: 'Returns aggregate stats: total jobs, success rate, active jobs count, and total LLM cost.' })
  @ApiResponse({ status: 200, description: 'Queue statistics', type: GenerationQueueStatsResponseDto })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  async getQueueStats() {
    return this.generatorService.getQueueStats();
  }

  /**
   * GET /api/v1/generation/queue/:jobId — Get job status and progress
   */
  @Get('queue/:jobId')
  @ApiOperation({ summary: 'Get job status and progress', description: 'Returns detailed information about a specific generation job including status, progress percentage, number of generated test cases, error details (if failed), and timing information.' })
  @ApiParam({ name: 'jobId', type: String, format: 'uuid', description: 'Generation job UUID' })
  @ApiResponse({ status: 200, description: 'Job status details', type: GenerationJobResponseDto })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 404, description: 'Job not found' })
  async getJobStatus(@Param('jobId', ParseUUIDPipe) jobId: string) {
    return this.generatorService.getJobStatus(jobId);
  }

  /**
   * POST /api/v1/generation/queue/:jobId/cancel — Cancel a job
   */
  @Post('queue/:jobId/cancel')
  @Roles('admin', 'qa_lead', 'qa_tester')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel a queued or in-progress job', description: 'Cancels a generation job that is in pending or processing state. Completed or already-cancelled jobs cannot be cancelled.' })
  @ApiParam({ name: 'jobId', type: String, format: 'uuid', description: 'Generation job UUID' })
  @ApiResponse({ status: 200, description: 'Job cancelled', type: JobActionResponseDto })
  @ApiResponse({ status: 400, description: 'Job cannot be cancelled (already completed/cancelled)' })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions' })
  async cancelJob(@Param('jobId', ParseUUIDPipe) jobId: string) {
    await this.generatorService.cancelJob(jobId);
    return { message: 'Job cancelled successfully' };
  }

  /**
   * POST /api/v1/generation/queue/:jobId/retry — Retry a failed job
   */
  @Post('queue/:jobId/retry')
  @Roles('admin', 'qa_lead', 'qa_tester')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Retry a failed job', description: 'Re-queues a job that is in failed state. Creates a new BullMQ job with the same parameters. Only failed jobs can be retried.' })
  @ApiParam({ name: 'jobId', type: String, format: 'uuid', description: 'Generation job UUID' })
  @ApiResponse({ status: 200, description: 'Job re-queued', type: JobActionResponseDto })
  @ApiResponse({ status: 400, description: 'Job is not in failed state' })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions' })
  async retryJob(
    @Param('jobId', ParseUUIDPipe) jobId: string,
    @CurrentUser() user: any,
  ) {
    await this.generatorService.retryJob(jobId, user.sub, user.role);
    return { message: 'Job re-queued successfully' };
  }
}
