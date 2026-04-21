import { Controller, Get, Param, ParseUUIDPipe, Post, Body, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { EvaluationService } from './evaluation.service';
import { TriggerEvaluationDto } from './dto/trigger-evaluation.dto';

@ApiTags('evaluation')
@ApiBearerAuth('bearer')
@Controller('evaluation')
@UseGuards(JwtAuthGuard, RolesGuard)
export class EvaluationController {
  constructor(private readonly evaluationService: EvaluationService) {}

  @Post('trigger')
  @Roles('admin', 'qa_lead', 'qa_tester')
  @ApiOperation({ summary: 'Queue evaluation for selected test cases' })
  @ApiResponse({ status: 202, description: 'Evaluation run queued' })
  triggerEvaluation(
    @Body() dto: TriggerEvaluationDto,
    @CurrentUser('sub') userId: string | null,
  ) {
    return this.evaluationService.triggerEvaluation(dto, userId);
  }

  @Get('runs/:runId')
  @Roles('admin', 'qa_lead', 'qa_tester', 'viewer')
  @ApiOperation({ summary: 'Get evaluation run summary and results' })
  getRun(@Param('runId', ParseUUIDPipe) runId: string) {
    return this.evaluationService.getRun(runId);
  }

  @Get('results/:testCaseId/latest')
  @Roles('admin', 'qa_lead', 'qa_tester', 'viewer')
  @ApiOperation({ summary: 'Get latest evaluation result for a test case' })
  getLatest(@Param('testCaseId', ParseUUIDPipe) testCaseId: string) {
    return this.evaluationService.getLatestResultForTestCase(testCaseId);
  }
}
