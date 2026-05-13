import { Controller, Get, Post, Put, Body, Param, UseGuards, HttpCode, HttpStatus, UseInterceptors } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiResponse, ApiParam, ApiBody } from '@nestjs/swagger';
import { JiraSyncService } from './jira-sync.service';
import { SyncJiraDto } from './dto/sync-jira.dto';
import { ProjectConfigResponseDto, ProjectMetaResponseDto } from './dto/project-config.dto';
import { UpdateJiraSyncConfigDto, FieldAssignmentDto } from './dto/update-jira-sync-config.dto';
import { PromptPreviewDto } from './dto/jira-sync-requests.dto';
import { ProcessTicketsDto } from './dto/process-tickets.dto';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { Roles } from '../../../common/decorators/roles.decorator';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { AuditInterceptor } from '../../../infrastructure/audit/audit.interceptor';

@ApiTags('jira-sync')
@ApiBearerAuth('bearer')
@Controller('jira/projects')
@UseGuards(JwtAuthGuard, RolesGuard)
@UseInterceptors(AuditInterceptor)
export class JiraSyncController {
  constructor(private readonly jiraSyncService: JiraSyncService) {}

  @Get(':key/meta')
  @ApiOperation({ summary: 'Fetch project metadata from Jira API' })
  @ApiParam({ name: 'key', type: String })
  @ApiResponse({ status: 200, type: ProjectMetaResponseDto })
  async getProjectMeta(@Param('key') key: string, @CurrentUser('sub') userId: string) {
    return this.jiraSyncService.getProjectMeta(key, userId);
  }

  @Get(':key/config')
  @ApiOperation({ summary: 'Get per-project sync configuration' })
  @ApiParam({ name: 'key', type: String })
  @ApiResponse({ status: 200, type: ProjectConfigResponseDto })
  async getProjectSyncConfig(@Param('key') key: string) {
    return this.jiraSyncService.getProjectSyncConfig(key);
  }

  @Post(':key/prompt-preview')
  @Roles('admin')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ 
    summary: 'Preview the rendered XML prompt for a sample ticket',
    description: 'Generates a preview of the prompt that would be sent to the LLM for parsing a ticket in this project. Can take optional unsaved field assignments to test configuration changes before applying them.'
  })
  @ApiParam({ name: 'key', type: String, description: 'Jira project key (e.g., PROJ)' })
  @ApiBody({ type: PromptPreviewDto })
  @ApiResponse({ status: 200, description: 'Rendered prompt preview including system prompt and user prompt' })
  async getPromptPreview(
    @Param('key') key: string,
    @CurrentUser('sub') userId: string,
    @Body() dto: PromptPreviewDto,
  ) {
    return this.jiraSyncService.getPromptPreview(key, userId, dto?.fieldsToExtract);
  }

  @Put(':key/config')
  @Roles('admin')
  @ApiOperation({ summary: 'Update per-project sync configuration' })
  @ApiParam({ name: 'key', type: String })
  @ApiBody({ type: UpdateJiraSyncConfigDto })
  @ApiResponse({ status: 200, type: ProjectConfigResponseDto })
  async updateProjectSyncConfig(@Param('key') key: string, @Body() dto: UpdateJiraSyncConfigDto) {
    return this.jiraSyncService.updateProjectSyncConfig(key, dto);
  }

  @Post('sync')
  @Roles('admin', 'qa_lead')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Trigger manual sync for multiple projects' })
  @ApiBody({ type: SyncJiraDto })
  @ApiResponse({ status: 200, description: 'Sync triggered' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  async syncTickets(
    @Body() dto: SyncJiraDto,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') userRole: string,
    @CurrentUser('tenantId') tenantId: string,
  ) {
    return this.jiraSyncService.syncTickets(userId, userRole, dto.projectKeys, dto.fullSync, tenantId);
  }

  @Post(':key/sync')
  @Roles('admin', 'qa_lead')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Trigger manual sync for a specific project' })
  @ApiParam({ name: 'key', type: String })
  @ApiResponse({ status: 200, description: 'Sync triggered' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  async syncProject(
    @Param('key') key: string,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') userRole: string,
    @CurrentUser('tenantId') tenantId: string,
  ) {
    return this.jiraSyncService.syncProject(key, userId, userRole, tenantId);
  }

  @Post('process')
  @Roles('admin', 'qa_lead')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Process specific tickets through the workflow' })
  @ApiBody({ type: ProcessTicketsDto })
  @ApiResponse({ status: 200, description: 'Processing started' })
  async processTickets(
    @Body() dto: ProcessTicketsDto,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') userRole: string,
    @CurrentUser('tenantId') tenantId: string,
  ) {
    return this.jiraSyncService.processTickets(dto.ticketIds, userId, userRole, tenantId);
  }

  @Post('resync')
  @Roles('admin', 'qa_lead')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Resync specific tickets from Jira' })
  @ApiBody({ type: ProcessTicketsDto })
  @ApiResponse({ status: 200, description: 'Resync complete' })
  async resyncTickets(@Body() dto: ProcessTicketsDto, @CurrentUser('sub') userId: string) {
    return this.jiraSyncService.resyncTickets(dto.ticketIds, userId);
  }
}
