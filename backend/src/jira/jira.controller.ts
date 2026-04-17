import {
  Controller,
  Get,
  Post,
  Delete,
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
} from '@nestjs/swagger';
import { JiraService } from './jira.service';
import { AddProjectDto } from './dto/add-project.dto';
import { SyncJiraDto } from './dto/sync-jira.dto';
import { TicketFilterDto } from './dto/ticket-filter.dto';
import {
  JiraTicketResponseDto,
  PaginatedTicketsResponseDto,
  JiraProjectResponseDto,
  JiraSyncResponseDto,
  JiraTokenValidationResponseDto,
  JiraTicketStatsResponseDto,
} from './dto/jira-response.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { UseInterceptors } from '@nestjs/common';
import { AuditInterceptor } from '../audit/audit.interceptor';

/**
 * Jira Controller
 *
 * REST endpoints for Jira integration (per backend.md Section 3.3).
 */
@ApiTags('jira')
@ApiBearerAuth('bearer')
@Controller('jira')
@UseGuards(JwtAuthGuard, RolesGuard)
@UseInterceptors(AuditInterceptor)
export class JiraController {
  constructor(private readonly jiraService: JiraService) {}

  // ─── Tickets ───────────────────────────────────────────────

  @Get('tickets')
  @ApiOperation({ summary: 'List fetched Jira tickets (paginated, filterable)', description: 'Returns tickets fetched from configured Jira projects. Filter by project key, status, module, issue type, priority. Includes parsed acceptance criteria and story points.' })
  @ApiResponse({ status: 200, description: 'Paginated list of Jira tickets', type: PaginatedTicketsResponseDto })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  async getTickets(@Query() filters: TicketFilterDto) {
    return this.jiraService.getTickets(filters);
  }

  @Get('tickets/stats')
  @ApiOperation({ summary: 'Get Jira ticket pipeline stats', description: 'Returns summary counts for Jira ticket pipeline states and last sync metadata.' })
  @ApiResponse({ status: 200, description: 'Jira ticket stats', type: JiraTicketStatsResponseDto })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  async getTicketStats() {
    return this.jiraService.getTicketStats();
  }

  @Get('tickets/:id')
  @ApiOperation({ summary: 'Get ticket details with parsed fields', description: 'Returns full ticket details including parsed acceptance criteria, story points, labels, sprint info, and linked test case generation jobs.' })
  @ApiParam({ name: 'id', type: String, format: 'uuid', description: 'Jira ticket UUID (internal)' })
  @ApiResponse({ status: 200, description: 'Ticket details', type: JiraTicketResponseDto })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 404, description: 'Ticket not found' })
  async getTicket(@Param('id', ParseUUIDPipe) id: string) {
    return this.jiraService.getTicketById(id);
  }

  // ─── Sync ─────────────────────────────────────────────────

  @Post('sync')
  @Roles('admin', 'qa_lead')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Trigger manual Jira sync', description: 'Initiates an immediate sync with Jira Cloud for the specified project keys. Fetches new and updated tickets, deduplicates against existing records. Requires admin or qa_lead role.' })
  @ApiBody({ type: SyncJiraDto })
  @ApiResponse({ status: 200, description: 'Sync completed with summary', type: JiraSyncResponseDto })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions (admin or qa_lead required)' })
  async syncTickets(
    @Body() dto: SyncJiraDto,
    @CurrentUser('sub') userId: string,
  ) {
    return this.jiraService.syncTickets(userId, dto.projectKeys);
  }

  // ─── Projects ──────────────────────────────────────────────

  @Get('projects')
  @ApiOperation({ summary: 'List configured Jira projects', description: 'Returns all Jira projects currently being monitored for ticket sync. Includes project key, name, sync frequency, and last sync timestamp.' })
  @ApiResponse({ status: 200, description: 'List of Jira projects', type: [JiraProjectResponseDto] })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  async getProjects() {
    return this.jiraService.getProjects();
  }

  @Post('projects')
  @Roles('admin')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Add Jira project to monitoring', description: 'Registers a new Jira project for automatic ticket sync. The project key must match an existing Jira Cloud project accessible via the configured credentials. Admin-only.' })
  @ApiBody({ type: AddProjectDto })
  @ApiResponse({ status: 201, description: 'Project added', type: JiraProjectResponseDto })
  @ApiResponse({ status: 400, description: 'Project already configured or invalid key' })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions (admin required)' })
  async addProject(
    @Body() dto: AddProjectDto,
    @CurrentUser('sub') userId: string,
  ) {
    return this.jiraService.addProject(dto, userId);
  }

  @Delete('projects/:id')
  @Roles('admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove Jira project from monitoring', description: 'Stops monitoring a Jira project. Existing tickets from this project are retained. Admin-only.' })
  @ApiParam({ name: 'id', type: String, format: 'uuid', description: 'Jira project UUID (internal)' })
  @ApiResponse({ status: 204, description: 'Project removed' })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions (admin required)' })
  @ApiResponse({ status: 404, description: 'Project not found' })
  async removeProject(@Param('id', ParseUUIDPipe) id: string) {
    await this.jiraService.removeProject(id);
  }

  // ─── Validation ────────────────────────────────────────────

  @Post('validate-token')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Validate Jira API token', description: 'Tests the current user\'s stored Jira API token against the Jira Cloud API. Returns whether the token is valid and the associated Jira account email.' })
  @ApiResponse({ status: 200, description: 'Token validation result', type: JiraTokenValidationResponseDto })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  async validateToken(@CurrentUser('sub') userId: string) {
    return this.jiraService.validateToken(userId);
  }
}
