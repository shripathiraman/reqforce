import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  UseGuards,
  HttpCode,
  HttpStatus,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiBody,
} from '@nestjs/swagger';
import { SettingsService } from './settings.service';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { Roles } from '../../../common/decorators/roles.decorator';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { AuditInterceptor } from '../../../infrastructure/audit/audit.interceptor';
import {
  UpdateLlmSettingsDto,
  LlmSettingsResponseDto,
  TestLlmConnectionDto,
  TestLlmConnectionResponseDto,
  TestWorkflowConnectivityDto,
  UpdateBudgetSettingsDto,
  BudgetSettingsResponseDto,
  BudgetUsageResponseDto,
  DetailedBudgetUsageResponseDto,
  FeatureFlagsSettingsDto,
  UpdateJiraWorkspaceConfigDto,
  JiraWorkspaceConfigResponseDto,
} from './dto/settings.dto';

@ApiTags('settings')
@ApiBearerAuth('bearer')
@Controller('settings')
@UseGuards(JwtAuthGuard, RolesGuard)
@UseInterceptors(AuditInterceptor)
@Roles('admin')
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get('llm')
  @ApiOperation({ summary: 'Get LLM configuration', description: 'Returns the active LLM provider and model configuration resolved from the database. The database is the sole source of truth; hardcoded defaults are used only when no DB record exists. Includes provider, model, workflow tuning, and masked API keys. Admin-only.' })
  @ApiResponse({ status: 200, description: 'Current LLM settings', type: LlmSettingsResponseDto })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions (admin required)' })
  async getLlmSettings() {
    return this.settingsService.getLlmSettings();
  }

  @Patch('llm')
  @ApiOperation({ summary: 'Update LLM provider and model settings', description: 'Updates the LLM provider configuration stored in the database. Changes take effect immediately for new generation jobs. Supports switching between OpenAI, Anthropic, Google, and Azure OpenAI providers. Admin-only.' })
  @ApiBody({ type: UpdateLlmSettingsDto })
  @ApiResponse({ status: 200, description: 'LLM settings updated', type: LlmSettingsResponseDto })
  @ApiResponse({ status: 400, description: 'Validation error (invalid provider, temperature, or token limits)' })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions (admin required)' })
  async updateLlmSettings(
    @Body() dto: UpdateLlmSettingsDto,
    @CurrentUser('sub') userId: string,
  ) {
    return this.settingsService.updateLlmSettings(dto, userId);
  }

  @Post('llm/test-connection')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Test LLM provider API key', description: 'Validates an API key by sending a lightweight request to the specified LLM provider. Returns success/failure status. Admin-only.' })
  @ApiBody({ type: TestLlmConnectionDto })
  @ApiResponse({ status: 200, description: 'Connection test result', type: TestLlmConnectionResponseDto })
  @ApiResponse({ status: 400, description: 'Validation error (unsupported provider)' })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions (admin required)' })
  async testLlmConnection(@Body() dto: TestLlmConnectionDto) {
    return this.settingsService.testLlmConnection(dto.provider, dto.apiKey);
  }

  @Post('llm/test-workflow')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Test workflow connectivity', description: 'Tests that the provider and model configured for a specific workflow are reachable using stored credentials. No raw API key needed.' })
  @ApiBody({ type: TestWorkflowConnectivityDto })
  @ApiResponse({ status: 200, description: 'Workflow connectivity test result' })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions (admin required)' })
  async testWorkflowConnectivity(
    @Body() dto: TestWorkflowConnectivityDto,
    @CurrentUser('sub') userId: string,
  ) {
    return this.settingsService.testWorkflowConnectivity(dto.workflow, userId);
  }

  @Get('llm/provider-statuses')
  @ApiOperation({ summary: 'Get provider connection statuses', description: 'Returns connection status for each known LLM provider (OpenAI, Groq, Gemini, Anthropic).' })
  @ApiResponse({ status: 200, description: 'Provider connection statuses' })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions (admin required)' })
  async getProviderStatuses() {
    return this.settingsService.getProviderStatuses();
  }

  @Post('llm/reset')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reset LLM settings to factory defaults', description: 'Restores the database LLM configuration to factory defaults. API keys are cleared. Changes take effect immediately for subsequent LLM calls. Admin-only.' })
  @ApiResponse({ status: 200, description: 'LLM settings reset to defaults', type: LlmSettingsResponseDto })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions (admin required)' })
  async resetLlmSettings(@CurrentUser('sub') userId: string) {
    return this.settingsService.resetLlmSettings(userId);
  }

  @Get('budget')
  @ApiOperation({ summary: 'Get budget configuration', description: 'Returns the current budget limits and threshold percentages. Budget can be configured as monthly dollar limits with warning and critical thresholds. Admin-only.' })
  @ApiResponse({ status: 200, description: 'Current budget settings', type: BudgetSettingsResponseDto })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions (admin required)' })
  async getBudgetSettings() {
    return this.settingsService.getBudgetSettings();
  }

  @Patch('budget')
  @ApiOperation({ summary: 'Update budget allocation and thresholds', description: 'Updates the monthly budget limit and notification thresholds. When usage crosses a threshold, notifications are sent to admin users. Admin-only.' })
  @ApiBody({ type: UpdateBudgetSettingsDto })
  @ApiResponse({ status: 200, description: 'Budget settings updated', type: BudgetSettingsResponseDto })
  @ApiResponse({ status: 400, description: 'Validation error (negative budget, threshold out of range)' })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions (admin required)' })
  async updateBudgetSettings(
    @Body() dto: UpdateBudgetSettingsDto,
    @CurrentUser('sub') userId: string,
  ) {
    return this.settingsService.updateBudgetSettings(dto, userId);
  }

  @Get('budget/usage')
  @ApiOperation({ summary: 'Get current budget usage vs limits', description: 'Returns real-time budget consumption data including total spend, remaining budget, percentage used, and breakdown by action type. Admin-only.' })
  @ApiResponse({ status: 200, description: 'Real-time budget consumption with breakdown', type: DetailedBudgetUsageResponseDto })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions (admin required)' })
  async getBudgetUsage() {
    return this.settingsService.getBudgetUsage();
  }

  @Get('feature-flags')
  @ApiOperation({
    summary: 'Get feature flags configuration',
    description: 'Returns feature flags persisted in database overrides. Admin-only.',
  })
  @ApiResponse({ status: 200, description: 'Current feature flags settings', type: FeatureFlagsSettingsDto })
  async getFeatureFlags() {
    return this.settingsService.getFeatureFlags();
  }

  @Patch('feature-flags')
  @ApiOperation({
    summary: 'Update feature flags configuration',
    description: 'Updates feature flags persisted in app configuration. Admin-only.',
  })
  @ApiBody({ type: FeatureFlagsSettingsDto })
  @ApiResponse({ status: 200, description: 'Feature flags updated', type: FeatureFlagsSettingsDto })
  async updateFeatureFlags(
    @Body() dto: FeatureFlagsSettingsDto,
    @CurrentUser('sub') userId: string,
  ) {
    return this.settingsService.updateFeatureFlags(dto, userId);
  }

  @Post('feature-flags/reset')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Reset feature flags to defaults',
    description: 'Deletes DB overrides for feature flags. Admin-only.',
  })
  @ApiResponse({ status: 200, description: 'Feature flags reset', type: FeatureFlagsSettingsDto })
  async resetFeatureFlags(@CurrentUser('sub') userId: string) {
    return this.settingsService.resetFeatureFlags(userId);
  }

  // ─── Jira Workspace Config ─────────────────────────────────

  @Get('jira')
  @ApiOperation({ summary: 'Get Jira workspace connection settings' })
  @ApiResponse({ status: 200, type: JiraWorkspaceConfigResponseDto })
  async getJiraWorkspaceConfig() {
    return this.settingsService.getJiraWorkspaceConfig();
  }

  @Patch('jira')
  @ApiOperation({ summary: 'Update Jira workspace connection settings' })
  @ApiBody({ type: UpdateJiraWorkspaceConfigDto })
  @ApiResponse({ status: 200, type: JiraWorkspaceConfigResponseDto })
  async updateJiraWorkspaceConfig(
    @Body() dto: UpdateJiraWorkspaceConfigDto,
    @CurrentUser('sub') userId: string,
  ) {
    return this.settingsService.updateJiraWorkspaceConfig(dto, userId);
  }

  @Post('jira/test-connection')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Test Jira service account connection' })
  @ApiBody({ type: UpdateJiraWorkspaceConfigDto })
  @ApiResponse({ status: 200, description: 'Connection test result' })
  async testJiraConnection(@Body() dto: UpdateJiraWorkspaceConfigDto) {
    return this.settingsService.testJiraConnection(dto);
  }
}
