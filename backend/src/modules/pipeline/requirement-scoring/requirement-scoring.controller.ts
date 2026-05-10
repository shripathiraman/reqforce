import {
  Controller,
  Post,
  Get,
  Param,
  Body,
  UseGuards,
  Request,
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
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { Roles } from '../../../common/decorators/roles.decorator';
import { RequirementScoringService } from './requirement-scoring.service';
import { ScoreTicketResponseDto } from './dto/score-response.dto';
import { SimulateScoreDto, BatchScoreDto } from './dto/requirement-scoring-requests.dto';

@ApiTags('requirement-scoring')
@ApiBearerAuth('bearer')
@Controller('requirement-scoring')
@UseGuards(JwtAuthGuard, RolesGuard)
export class RequirementScoringController {
  constructor(private readonly scoringService: RequirementScoringService) {}

  @Post(':ticketId/score')
  @Roles('admin', 'qa_lead', 'qa_tester')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ 
    summary: 'Calculate requirement quality score for a ticket',
    description: 'Triggers a real-time LLM-based evaluation of the ticket description against project-specific scoring rules. Results are persisted to the database and affect the project\'s quality dashboard.'
  })
  @ApiParam({ name: 'ticketId', type: String, format: 'uuid', description: 'Internal ticket UUID' })
  @ApiResponse({ status: 200, description: 'Score calculated and persisted successfully', type: ScoreTicketResponseDto })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 404, description: 'Ticket not found' })
  async scoreTicket(@Param('ticketId') ticketId: string, @Request() req: any) {
    return this.scoringService.scoreTicket(ticketId, req.user.id, req.user.role);
  }

  @Post(':ticketId/simulate')
  @Roles('admin', 'qa_lead', 'qa_tester')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ 
    summary: 'Simulate requirement score with a draft description',
    description: 'Dry-run evaluation that uses a provided description override instead of the stored one. Useful for testing improvements to requirements before saving them. Results are NOT persisted.'
  })
  @ApiParam({ name: 'ticketId', type: String, format: 'uuid', description: 'Internal ticket UUID' })
  @ApiBody({ type: SimulateScoreDto })
  @ApiResponse({ status: 200, description: 'Simulated score calculated successfully', type: ScoreTicketResponseDto })
  async simulateScore(
    @Param('ticketId') ticketId: string,
    @Body() dto: SimulateScoreDto,
    @Request() req: any,
  ) {
    return this.scoringService.simulateScore(ticketId, dto.descriptionOverride, req.user.id, req.user.role);
  }

  @Post('batch')
  @Roles('admin', 'qa_lead')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ 
    summary: 'Enqueue multiple tickets for background scoring',
    description: 'Adds multiple scoring jobs to the background queue (BullMQ). Returns immediately with acceptance status. Monitor progress via audit logs or ticket status.'
  })
  @ApiBody({ type: BatchScoreDto })
  @ApiResponse({ status: 202, description: 'Batch scoring jobs successfully enqueued' })
  async scoreBatch(@Body() dto: BatchScoreDto, @Request() req: any) {
    await this.scoringService.enqueueScoreForTickets(dto.ticketIds, req.user.id, req.user.role);
    return { accepted: true, count: dto.ticketIds.length };
  }

  @Get(':ticketId')
  @Roles('admin', 'qa_lead', 'qa_tester', 'viewer')
  @ApiOperation({ summary: 'Get the latest requirement score for a ticket' })
  @ApiParam({ name: 'ticketId', type: String, format: 'uuid' })
  @ApiResponse({ status: 200, description: 'Requirement score details', type: ScoreTicketResponseDto })
  @ApiResponse({ status: 404, description: 'Ticket not found' })
  async getEvaluation(@Param('ticketId') ticketId: string) {
    return this.scoringService.getEvaluation(ticketId);
  }
}
