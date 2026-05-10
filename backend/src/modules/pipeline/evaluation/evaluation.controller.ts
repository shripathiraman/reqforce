import { Controller, Get, Param, ParseUUIDPipe, Post, Body, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags, ApiParam } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { Roles } from '../../../common/decorators/roles.decorator';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { EvaluationService } from './evaluation.service';
import { TriggerEvaluationDto } from './dto/trigger-evaluation.dto';
import {
  EvaluationTriggerResponseDto,
  EvaluationRunResponseDto,
  EvaluationResultResponseDto,
} from './dto/evaluation-response.dto';

@ApiTags('evaluation')
@ApiBearerAuth('bearer')
@Controller('evaluation')
@UseGuards(JwtAuthGuard, RolesGuard)
export class EvaluationController {
  constructor(private readonly evaluationService: EvaluationService) {}

  @Post('trigger')
  @Roles('admin', 'qa_lead', 'qa_tester')
  @ApiOperation({ summary: 'Queue evaluation for selected test cases', description: 'Triggers LLM-based quality metrics (correctness, structural quality, etc.) for a set of test cases. Returns a runId to track progress.' })
  @ApiResponse({ status: 202, description: 'Evaluation run queued', type: EvaluationTriggerResponseDto })
  @ApiResponse({ status: 400, description: 'Invalid test case IDs' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  triggerEvaluation(
    @Body() dto: TriggerEvaluationDto,
    @CurrentUser('sub') userId: string | null,
  ) {
    return this.evaluationService.triggerEvaluation(dto, userId);
  }

  @Get('runs/:runId')
  @Roles('admin', 'qa_lead', 'qa_tester', 'viewer')
  @ApiOperation({ summary: 'Get evaluation run summary and results', description: 'Returns the status and aggregated scores for an evaluation run, including individual test case results.' })
  @ApiParam({ name: 'runId', type: String, format: 'uuid' })
  @ApiResponse({ status: 200, description: 'Evaluation run details', type: EvaluationRunResponseDto })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 404, description: 'Run not found' })
  getRun(@Param('runId', ParseUUIDPipe) runId: string) {
    return this.evaluationService.getRun(runId);
  }

  @Get('results/:testCaseId/latest')
  @Roles('admin', 'qa_lead', 'qa_tester', 'viewer')
  @ApiOperation({ summary: 'Get latest evaluation result for a test case' })
  @ApiParam({ name: 'testCaseId', type: String, format: 'uuid' })
  @ApiResponse({ status: 200, description: 'Latest evaluation result', type: EvaluationResultResponseDto })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 404, description: 'No results found for test case' })
  getLatest(@Param('testCaseId', ParseUUIDPipe) testCaseId: string) {
    return this.evaluationService.getLatestResultForTestCase(testCaseId);
  }
}
