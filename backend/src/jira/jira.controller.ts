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
import { UpdateProjectDto } from './dto/update-project.dto';
import { SyncJiraDto } from './dto/sync-jira.dto';
import { TicketFilterDto } from './dto/ticket-filter.dto';
import { SaveProjectConfigDto, ProjectConfigResponseDto, ProjectMetaResponseDto } from './dto/project-config.dto';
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
import { AuditInterceptor } from '../audit/audit.interceptor';

@ApiTags('jira')
@ApiBearerAuth('bearer')
@Controller('jira')
@UseGuards(JwtAuthGuard, RolesGuard)
@UseInterceptors(AuditInterceptor)
export class JiraController {
  constructor(private readonly jiraService: JiraService) {}

  // ─── Tickets ───────────────────────────────────────────────

  @Get('tickets')
  @ApiOperation({
    summary: 'List fetched Jira tickets (paginated, filterable)',
    description: 'Returns tickets fetched from configured Jira projects. Filter by project key, status, module, issue type, priority.',
  })
  @ApiResponse({ status: 200, description: 'Paginated list of Jira tickets', type: PaginatedTicketsResponseDto })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  async getTickets(@Query() filters: TicketFilterDto) {
    return this.jiraService.getTickets(filters);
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

  // ─── Sync ─────────────────────────────────────────────────

  @Post('sync')
  @Roles('admin', 'qa_lead')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Trigger manual Jira sync for all or specified projects',
    description: 'Syncs all configured projects or a subset. Applies per-project issue type and status filters.',
  })
  @ApiBody({ type: SyncJiraDto })
  @ApiResponse({ status: 200, description: 'Sync completed', type: JiraSyncResponseDto })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions (admin or qa_lead required)' })
  async syncTickets(
    @Body() dto: SyncJiraDto,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') userRole: string,
  ) {
    return this.jiraService.syncTickets(userId, userRole, dto.projectKeys, dto.fullSync);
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

  // ─── Per-Project Config ────────────────────────────────────

  @Get('projects/:key/meta')
  @ApiOperation({
    summary: 'Fetch issue types and statuses for a project from Jira API',
    description: 'Calls the Jira Cloud API to retrieve available issue types and statuses for the given project key. Used to populate the per-project sync rules UI.',
  })
  @ApiParam({ name: 'key', type: String, example: 'TES', description: 'Jira project key' })
  @ApiResponse({ status: 200, description: 'Project metadata from Jira', type: ProjectMetaResponseDto })
  @ApiResponse({ status: 400, description: 'No Jira credentials configured' })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 404, description: 'Project not found' })
  async getProjectMeta(
    @Param('key') key: string,
    @CurrentUser('sub') userId: string,
  ) {
    return this.jiraService.getProjectMeta(key, userId);
  }

  @Get('projects/:key/config')
  @ApiOperation({
    summary: 'Get per-project sync configuration',
    description: 'Returns the allowed issue types, trigger statuses, and auto-generate flag for this project.',
  })
  @ApiParam({ name: 'key', type: String, example: 'TES' })
  @ApiResponse({ status: 200, description: 'Project sync config', type: ProjectConfigResponseDto })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 404, description: 'Project not found' })
  async getProjectConfig(@Param('key') key: string) {
    return this.jiraService.getProjectConfig(key);
  }

  @Put('projects/:key/config')
  @Roles('admin')
  @ApiOperation({
    summary: 'Save per-project sync configuration',
    description: 'Admin-only. Sets the allowed issue types, trigger statuses, and auto-generate flag for this project. Empty arrays mean "all allowed".',
  })
  @ApiParam({ name: 'key', type: String, example: 'TES' })
  @ApiBody({ type: SaveProjectConfigDto })
  @ApiResponse({ status: 200, description: 'Config saved', type: ProjectConfigResponseDto })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 403, description: 'Admin required' })
  @ApiResponse({ status: 404, description: 'Project not found' })
  async saveProjectConfig(
    @Param('key') key: string,
    @Body() dto: SaveProjectConfigDto,
  ) {
    return this.jiraService.saveProjectConfig(key, dto);
  }

  @Post('projects/:key/sync')
  @Roles('admin', 'qa_lead')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Sync a single Jira project',
    description: 'Triggers an immediate sync for the specified project only, applying its per-project sync rules.',
  })
  @ApiParam({ name: 'key', type: String, example: 'TES' })
  @ApiResponse({ status: 200, description: 'Sync result', schema: { example: { synced: 5 } } })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 403, description: 'Admin or qa_lead required' })
  @ApiResponse({ status: 404, description: 'Project not found' })
  async syncProject(
    @Param('key') key: string,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') userRole: string,
  ) {
    return this.jiraService.syncProject(key, userId, userRole);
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
