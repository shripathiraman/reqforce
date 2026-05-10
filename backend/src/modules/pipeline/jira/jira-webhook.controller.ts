import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Headers,
  Query,
  Logger,
  HttpCode,
  HttpStatus,
  ParseUUIDPipe,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiParam,
  ApiBody,
  ApiHeader,
} from '@nestjs/swagger';
import { Public } from '../../../common/decorators/public.decorator';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { Roles } from '../../../common/decorators/roles.decorator';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { AuditInterceptor } from '../../../infrastructure/audit/audit.interceptor';
import { JiraService } from './jira.service';
import { RegisterWebhookDto, UpdateWebhookDto } from './dto/webhook.dto';
import { JiraWebhookResponseDto, WebhookReceiveResponseDto } from './dto/jira-response.dto';

/**
 * Jira Webhook Controller — Stage 1.1
 *
 * Two sections:
 *  1. Admin CRUD (JWT-protected) for managing webhook registrations.
 *  2. Public POST receiver that Jira Cloud calls.
 */
@ApiTags('jira')
@Controller('jira/webhooks')
export class JiraWebhookController {
  private readonly logger = new Logger(JiraWebhookController.name);

  constructor(private readonly jiraService: JiraService) {}

  // ─── Admin CRUD ────────────────────────────────────────────

  @Get()
  @ApiBearerAuth('bearer')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @UseInterceptors(AuditInterceptor)
  @Roles('admin')
  @ApiOperation({ summary: 'List registered webhooks', description: 'Returns all configured Jira webhook registrations including their callback URLs, events, and status. Admin-only.' })
  @ApiResponse({ status: 200, description: 'List of webhooks', type: [JiraWebhookResponseDto] })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions (admin required)' })
  async listWebhooks() {
    return this.jiraService.listWebhooks();
  }

  @Post()
  @ApiBearerAuth('bearer')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @UseInterceptors(AuditInterceptor)
  @Roles('admin')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Register a new Jira webhook', description: 'Registers a new webhook in the database and returns the callback URL to configure in Jira Cloud. Supports HMAC-SHA256 signature verification. Admin-only.' })
  @ApiBody({ type: RegisterWebhookDto })
  @ApiResponse({ status: 201, description: 'Webhook created with callback URL', type: JiraWebhookResponseDto })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions (admin required)' })
  async registerWebhook(
    @Body() dto: RegisterWebhookDto,
    @CurrentUser('sub') userId: string,
  ) {
    return this.jiraService.registerWebhook(dto, userId);
  }

  @Patch(':id')
  @ApiBearerAuth('bearer')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @UseInterceptors(AuditInterceptor)
  @Roles('admin')
  @ApiOperation({ summary: 'Update a webhook registration', description: 'Update webhook events, secret, or active status. Admin-only.' })
  @ApiParam({ name: 'id', type: String, format: 'uuid', description: 'Webhook registration UUID' })
  @ApiBody({ type: UpdateWebhookDto })
  @ApiResponse({ status: 200, description: 'Webhook updated', type: JiraWebhookResponseDto })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions (admin required)' })
  @ApiResponse({ status: 404, description: 'Webhook not found' })
  async updateWebhook(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateWebhookDto,
  ) {
    return this.jiraService.updateWebhook(id, dto);
  }

  @Delete(':id')
  @ApiBearerAuth('bearer')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @UseInterceptors(AuditInterceptor)
  @Roles('admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a webhook registration', description: 'Removes a webhook registration. Jira will no longer send events to the callback URL. Admin-only.' })
  @ApiParam({ name: 'id', type: String, format: 'uuid', description: 'Webhook registration UUID' })
  @ApiResponse({ status: 204, description: 'Webhook deleted' })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions (admin required)' })
  @ApiResponse({ status: 404, description: 'Webhook not found' })
  async deleteWebhook(@Param('id', ParseUUIDPipe) id: string) {
    await this.jiraService.deleteWebhook(id);
  }

  // ─── Public Receiver ──────────────────────────────────────

  @Public()
  @Post('receive/:id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Receive webhook payload from Jira', description: 'Public endpoint called by Jira Cloud when events occur. Verifies the HMAC-SHA256 signature (x-hub-signature header) if a secret is configured, then processes the event (issue created, updated, deleted). No authentication required — signature verification serves as the trust mechanism.' })
  @ApiParam({ name: 'id', type: String, format: 'uuid', description: 'Webhook registration ID' })
  @ApiHeader({ name: 'x-hub-signature', required: false, description: 'HMAC-SHA256 signature of the payload for verification' })
  @ApiResponse({ status: 200, description: 'Event accepted and processed', type: WebhookReceiveResponseDto })
  @ApiResponse({ status: 401, description: 'Invalid HMAC signature' })
  @ApiResponse({ status: 404, description: 'Webhook registration not found' })
  async receiveWebhook(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, unknown>,
    @Headers('x-hub-signature') signature?: string,
  ) {
    return this.jiraService.handleWebhookEvent(id, body, signature);
  }
}
