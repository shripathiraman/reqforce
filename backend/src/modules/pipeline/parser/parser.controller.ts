import {
  Controller,
  Post,
  Body,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
} from '@nestjs/swagger';
import { ParserService } from './parser.service';
import { JiraService } from '../jira/jira.service';
import { ParseTicketsDto } from './dto/parse-tickets.dto';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { Roles } from '../../../common/decorators/roles.decorator';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { UseInterceptors } from '@nestjs/common';
import { AuditInterceptor } from '../../../infrastructure/audit/audit.interceptor';

/**
 * Parser Controller
 *
 * REST endpoints for requirement parsing (Step 4 of the workflow).
 */
@ApiTags('parser')
@ApiBearerAuth('bearer')
@Controller('parser')
@UseGuards(JwtAuthGuard, RolesGuard)
@UseInterceptors(AuditInterceptor)
export class ParserController {
  constructor(
    private readonly parserService: ParserService,
    private readonly jiraService: JiraService,
  ) {}

  /**
   * POST /api/v1/parser/parse — Parse raw Jira tickets into structured requirements
   */
  @Post('parse')
  @Roles('admin', 'qa_lead', 'qa_tester')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ 
    summary: 'Parse raw Jira tickets into structured requirements',
    description: 'Takes raw data from synced Jira tickets and uses LLM to extract structured requirements (As-a-user, Acceptance Criteria, etc.) based on project-specific field assignments. This is a prerequisite for test case generation.'
  })
  @ApiResponse({ status: 200, description: 'Tickets successfully parsed and structured requirements stored.' })
  @ApiResponse({ status: 400, description: 'Invalid ticket IDs, missing configuration, or LLM parsing failure.' })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token.' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions (admin, qa_lead, or qa_tester required).' })
  async parseTickets(
    @Body() dto: ParseTicketsDto,
    @CurrentUser() user: any,
  ) {
    // Fetch full ticket entities
    const tickets = await Promise.all(
      dto.ticketIds.map(id => this.jiraService.getTicketById(id)),
    );

    return this.parserService.parseTickets(tickets, user.sub, user.role);
  }
}
