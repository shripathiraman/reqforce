import {
  Controller,
  Get,
  Query,
  Param,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiQuery,
  ApiParam,
} from '@nestjs/swagger';
import { AuditService } from './audit.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { AuditActionType, AuditEntityType } from './entities/audit-log.entity';
import { PaginatedAuditLogsResponseDto, AuditStatsResponseDto, AuditLogResponseDto } from './dto/audit-response.dto';

@ApiTags('audit')
@ApiBearerAuth('bearer')
@Controller('audit')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get('logs')
  @ApiOperation({
    summary: 'Get audit logs with filters and pagination',
    description: 'Returns a paginated list of audit log entries with optional filtering by user, action type, entity type, date range, and free-text search. Results are sorted by creation date (newest first) by default. Admin-only endpoint.',
  })
  @ApiQuery({ name: 'page', required: false, type: Number, description: 'Page number (1-based)', example: 1 })
  @ApiQuery({ name: 'pageSize', required: false, type: Number, description: 'Items per page (max 100)', example: 20 })
  @ApiQuery({ name: 'userId', required: false, type: String, description: 'Filter by user UUID' })
  @ApiQuery({ name: 'userRole', required: false, type: String, enum: ['admin', 'qa_lead', 'qa_tester', 'viewer'], description: 'Filter by user role' })
  @ApiQuery({ name: 'actionType', required: false, enum: AuditActionType, description: 'Filter by action type' })
  @ApiQuery({ name: 'entityType', required: false, enum: AuditEntityType, description: 'Filter by entity type' })
  @ApiQuery({ name: 'entityId', required: false, type: String, description: 'Filter by entity UUID' })
  @ApiQuery({ name: 'search', required: false, type: String, description: 'Free-text search across entity_id, user_id, ip_address (case-insensitive)' })
  @ApiQuery({ name: 'startDate', required: false, type: String, description: 'Filter logs created on or after this date (ISO 8601)', example: '2026-04-01T00:00:00.000Z' })
  @ApiQuery({ name: 'endDate', required: false, type: String, description: 'Filter logs created on or before this date (ISO 8601)', example: '2026-04-16T23:59:59.999Z' })
  @ApiQuery({ name: 'sortBy', required: false, type: String, enum: ['createdAt', 'actionType', 'entityType', 'userRole'], description: 'Column to sort by' })
  @ApiQuery({ name: 'sortOrder', required: false, enum: ['ASC', 'DESC'], description: 'Sort direction', example: 'DESC' })
  @ApiResponse({ status: 200, description: 'Paginated audit log entries', type: PaginatedAuditLogsResponseDto })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions (admin role required)' })
  async getLogs(
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('userId') userId?: string,
    @Query('userRole') userRole?: string,
    @Query('actionType') actionType?: AuditActionType,
    @Query('entityType') entityType?: AuditEntityType,
    @Query('entityId') entityId?: string,
    @Query('search') search?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('sortBy') sortBy?: string,
    @Query('sortOrder') sortOrder?: 'ASC' | 'DESC',
  ) {
    return this.auditService.findAllAdvanced({
      page: page ? parseInt(page, 10) : undefined,
      pageSize: pageSize ? parseInt(pageSize, 10) : undefined,
      userId,
      userRole,
      actionType,
      entityType,
      entityId,
      search,
      startDate,
      endDate,
      sortBy,
      sortOrder,
    });
  }

  @Get('logs/stats')
  @ApiOperation({
    summary: 'Get audit log summary statistics',
    description: 'Returns aggregated statistics for the audit dashboard. When entityType is provided, all counts are scoped to that entity category (e.g. only USER events for user activity page). Admin-only endpoint.',
  })
  @ApiQuery({ name: 'entityType', required: false, enum: AuditEntityType, description: 'Scope stats to a specific entity type for category pages' })
  @ApiResponse({ status: 200, description: 'Audit statistics for dashboard cards', type: AuditStatsResponseDto })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions (admin role required)' })
  async getStats(@Query('entityType') entityType?: AuditEntityType) {
    return this.auditService.getStats(entityType);
  }

  @Get('logs/:id')
  @ApiOperation({
    summary: 'Get a single audit log entry by ID',
    description: 'Returns complete details of a single audit log entry including before/after snapshots, IP address, and user agent. Admin-only endpoint.',
  })
  @ApiParam({ name: 'id', type: String, description: 'Audit log entry UUID', example: '550e8400-e29b-41d4-a716-446655440000' })
  @ApiResponse({ status: 200, description: 'Audit log entry details', type: AuditLogResponseDto })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions (admin role required)' })
  @ApiResponse({ status: 404, description: 'Audit log entry not found' })
  async getLogById(@Param('id') id: string) {
    return this.auditService.findById(id);
  }
}
