import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
  UseInterceptors,
  BadRequestException,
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
import { ParserService } from '../parser/parser.service';
import { AddProjectDto } from './dto/add-project.dto';
import { UpdateProjectDto } from './dto/update-project.dto';
import { SyncJiraDto } from './dto/sync-jira.dto';
import { TicketFilterDto } from './dto/ticket-filter.dto';
import { ProjectConfigResponseDto, ProjectMetaResponseDto } from './dto/project-config.dto';
import {
  JiraTicketResponseDto,
  PaginatedTicketsResponseDto,
  JiraProjectResponseDto,
  JiraSyncResponseDto,
  JiraTokenValidationResponseDto,
  JiraTicketStatsResponseDto,
} from './dto/jira-response.dto';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { Roles } from '../../../common/decorators/roles.decorator';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { AuditInterceptor } from '../../../infrastructure/audit/audit.interceptor';

@ApiTags('jira')
@ApiBearerAuth('bearer')
@Controller('jira')
@UseGuards(JwtAuthGuard, RolesGuard)
@UseInterceptors(AuditInterceptor)
export class JiraController {
  constructor(
    private readonly jiraService: JiraService,
    private readonly parserService: ParserService,
  ) {}

  // ─── Tickets ───────────────────────────────────────────────

  @Get('tickets')
  @ApiOperation({
    summary: 'List fetched Jira tickets (paginated, filterable)',
    description: 'Returns tickets fetched from configured Jira projects. Filter by project key, status, module, issue type, priority.',
  })
  @ApiResponse({ status: 200, description: 'Paginated list of Jira tickets', type: PaginatedTicketsResponseDto })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  async getTickets(
    @Query() filters: TicketFilterDto,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') userRole: string,
  ) {
    return this.jiraService.getTickets(filters, userId, userRole);
  }

  @Get('tickets/stats')
  @ApiOperation({ summary: 'Get Jira ticket pipeline stats' })
  @ApiResponse({ status: 200, description: 'Jira ticket stats', type: JiraTicketStatsResponseDto })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  async getTicketStats() {
    return this.jiraService.getTicketStats();
  }

  @Get('tickets/:id')
  @ApiOperation({ summary: 'Get ticket details with parsed fields' })
  @ApiParam({ name: 'id', type: String, format: 'uuid', description: 'Jira ticket UUID (internal)' })
  @ApiResponse({ status: 200, description: 'Ticket details', type: JiraTicketResponseDto })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 404, description: 'Ticket not found' })
  async getTicket(@Param('id', ParseUUIDPipe) id: string) {
    return this.jiraService.getTicketById(id);
  }

  @Patch('tickets/:id')
  @Roles('admin', 'qa_lead', 'qa_tester')
  @ApiOperation({ summary: 'Update ticket description (for in-app editing before re-scoring)' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  async updateTicketDescription(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { description?: string },
  ) {
    return this.jiraService.updateTicketContent(id, body);
  }

  @Post('tickets/:id/review')
  @Roles('admin', 'qa_lead', 'qa_tester')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Submit human review decision for a REVIEW_REQUIRED ticket' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiBody({ schema: { example: { decision: 'approved', comment: 'Looks good' } } })
  @ApiResponse({ status: 200, description: 'Review recorded' })
  @ApiResponse({ status: 400, description: 'Ticket is not in REVIEW_REQUIRED status' })
  async reviewTicket(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { decision: 'approved' | 'rejected'; comment?: string },
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') userRole: string,
  ) {
    if (!['approved', 'rejected'].includes(body.decision)) {
      throw new BadRequestException('decision must be "approved" or "rejected"');
    }
    return this.jiraService.reviewTicket(id, body.decision, body.comment, userId, userRole);
  }

  @Post('tickets/:id/cancel')
  @Roles('admin', 'qa_lead', 'qa_tester')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel an in-progress ticket' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiResponse({ status: 200, description: 'Ticket cancelled' })
  @ApiResponse({ status: 400, description: 'Ticket is in a non-cancellable status' })
  async cancelTicket(@Param('id', ParseUUIDPipe) id: string) {
    return this.jiraService.cancelTicket(id);
  }

  @Post('tickets/:id/reprocess')
  @Roles('admin', 'qa_lead')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Trigger full reprocessing of a GENERATED or NEEDS_FIX ticket' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiResponse({ status: 200, description: 'Ticket reset to READY_FOR_PARSING' })
  @ApiResponse({ status: 400, description: 'Ticket cannot be reprocessed from its current status' })
  async reprocessTicket(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') userRole: string,
  ) {
    const ticket = await this.jiraService.reprocessTicket(id);
    await this.parserService.enqueueParseForTickets([ticket.id], userId, userRole);
    return ticket;
  }

  @Post('tickets/:id/requeue')
  @Roles('admin', 'qa_lead')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Re-queue a NEEDS_FIX ticket that already has parsedFields' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiResponse({ status: 200, description: 'Ticket re-queued for generation' })
  @ApiResponse({ status: 400, description: 'Ticket is not in NEEDS_FIX or missing parsedFields' })
  async requeueTicket(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') userRole: string,
  ) {
    return this.jiraService.requeueTicket(id, userId, userRole);
  }


  // ─── Projects ──────────────────────────────────────────────

  @Get('projects')
  @ApiOperation({ summary: 'List configured Jira projects' })
  @ApiResponse({ status: 200, description: 'List of Jira projects', type: [JiraProjectResponseDto] })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  async getProjects() {
    return this.jiraService.getProjects();
  }

  @Post('projects')
  @Roles('admin')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Add Jira project to monitoring', description: 'Admin-only. Registers a new Jira project for ticket sync.' })
  @ApiBody({ type: AddProjectDto })
  @ApiResponse({ status: 201, description: 'Project added', type: JiraProjectResponseDto })
  @ApiResponse({ status: 400, description: 'Project already configured or invalid key' })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 403, description: 'Admin required' })
  async addProject(
    @Body() dto: AddProjectDto,
    @CurrentUser('sub') userId: string,
  ) {
    return this.jiraService.addProject(dto, userId);
  }

  @Delete('projects/:id')
  @Roles('admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove Jira project from monitoring', description: 'Admin-only. Removes a project; existing tickets are retained.' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiResponse({ status: 204, description: 'Project removed' })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 403, description: 'Admin required' })
  @ApiResponse({ status: 404, description: 'Project not found' })
  async removeProject(@Param('id', ParseUUIDPipe) id: string) {
    await this.jiraService.removeProject(id);
  }

  @Put('projects/:id')
  @Roles('admin')
  @ApiOperation({ summary: 'Update Jira project details', description: 'Admin-only. Updates project name, key, url, or polling status.' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiBody({ type: UpdateProjectDto })
  @ApiResponse({ status: 200, description: 'Project updated', type: JiraProjectResponseDto })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 403, description: 'Admin required' })
  @ApiResponse({ status: 404, description: 'Project not found' })
  async updateProject(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProjectDto,
  ) {
    return this.jiraService.updateProject(id, dto);
  }


  // ─── Project Members ───────────────────────────────────────

  @Get('projects/:key/members')
  @ApiOperation({ summary: 'List users assigned to a project' })
  @ApiParam({ name: 'key', type: String })
  async getProjectMembers(@Param('key') key: string) {
    return this.jiraService.getProjectMembers(key);
  }

  @Post('projects/:key/members')
  @Roles('admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Add a user to a project' })
  @ApiParam({ name: 'key', type: String })
  @ApiBody({ schema: { example: { userId: 'uuid' } } })
  async addProjectMember(
    @Param('key') key: string,
    @Body() body: { userId: string },
    @CurrentUser('sub') adminId: string,
  ) {
    await this.jiraService.addProjectMember(key, body.userId, adminId);
  }

  @Delete('projects/:key/members/:userId')
  @Roles('admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove a user from a project' })
  @ApiParam({ name: 'key', type: String })
  @ApiParam({ name: 'userId', type: String })
  async removeProjectMember(@Param('key') key: string, @Param('userId') userId: string) {
    await this.jiraService.removeProjectMember(key, userId);
  }

  // ─── Validation ────────────────────────────────────────────

  @Post('validate-token')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Validate Jira API token' })
  @ApiResponse({ status: 200, description: 'Token validation result', type: JiraTokenValidationResponseDto })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  async validateToken(@CurrentUser('sub') userId: string) {
    return this.jiraService.validateToken(userId);
  }
}
