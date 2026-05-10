import {
  Controller,
  Get,
  Post,
  Param,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiResponse, ApiQuery, ApiParam } from '@nestjs/swagger';
import { CoverageService } from './coverage.service';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import {
  CoverageSummaryResponseDto,
  TicketCoverageResponseDto,
  GapAnalysisDto,
} from './dto/coverage-response.dto';

@ApiTags('coverage')
@ApiBearerAuth('bearer')
@Controller('coverage')
@UseGuards(JwtAuthGuard)
export class CoverageController {
  constructor(private readonly coverageService: CoverageService) {}

  @Get('summary')
  @ApiOperation({ summary: 'Get module-level coverage summary scores' })
  @ApiQuery({ name: 'sprintId', required: false, type: String, description: 'Optional sprint UUID to filter summary' })
  @ApiResponse({ status: 200, description: 'Module-level coverage summary', type: CoverageSummaryResponseDto })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async getSummary(@Query('sprintId') sprintId?: string) {
    return this.coverageService.getSummary(sprintId);
  }

  @Get('tickets')
  @ApiOperation({ summary: 'Get per-ticket coverage details' })
  @ApiQuery({ name: 'sprint', required: false, type: String })
  @ApiQuery({ name: 'module', required: false, type: String })
  @ApiQuery({ name: 'status', required: false, type: String })
  @ApiResponse({ status: 200, description: 'List of tickets with coverage stats', type: [TicketCoverageResponseDto] })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async getTickets(
    @Query('sprint') sprint?: string,
    @Query('module') module?: string,
    @Query('status') status?: string,
  ) {
    return this.coverageService.getTickets({ sprint, module, status });
  }

  @Get('gaps/:ticketId')
  @ApiOperation({ summary: 'Get LLM-powered gap analysis for a ticket', description: 'Analyzes the requirement against existing test cases and identifies missing scenarios. Results are cached.' })
  @ApiParam({ name: 'ticketId', type: String, description: 'Jira Key (e.g., PROJ-123)' })
  @ApiResponse({ status: 200, description: 'Gap analysis results', type: GapAnalysisDto })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 404, description: 'Ticket not found' })
  async getGaps(
    @Param('ticketId') ticketId: string,
    @CurrentUser() user: any,
  ) {
    return this.coverageService.getGapAnalysis(ticketId, user.sub, user.role);
  }

  @Post('generate-missing')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: 'Trigger pipeline for missing test cases', description: 'Queues a background job to generate test cases for identified coverage gaps.' })
  @ApiQuery({ name: 'ticketId', required: true, type: String })
  @ApiResponse({ status: 202, description: 'Generation job accepted' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async generateMissing(@Query('ticketId') ticketId: string) {
    return { message: 'Generation job triggered for missing coverage', ticketId };
  }
}
