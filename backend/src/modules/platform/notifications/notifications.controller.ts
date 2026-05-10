import {
  Controller,
  Get,
  Patch,
  Post,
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
  ApiQuery,
} from '@nestjs/swagger';
import { NotificationsService } from './notifications.service';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import {
  NotificationResponseDto,
  PaginatedNotificationsResponseDto,
  MarkAllReadResponseDto,
  UnreadCountResponseDto,
} from './dto/notification-response.dto';

/**
 * Notifications Controller
 *
 * REST endpoints for notification management (per backend.md Section 3.7).
 */
@ApiTags('notifications')
@ApiBearerAuth('bearer')
@Controller('notifications')
@UseGuards(JwtAuthGuard)
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  /**
   * GET /api/v1/notifications — List notifications (paginated)
   */
  @Get()
  @ApiOperation({ summary: 'List notifications for current user', description: 'Returns the authenticated user\'s notifications in reverse chronological order. Includes generation completions, review requests, budget warnings, and system alerts.' })
  @ApiQuery({ name: 'page', required: false, type: Number, description: 'Page number (1-based)', example: 1 })
  @ApiQuery({ name: 'pageSize', required: false, type: Number, description: 'Items per page', example: 20 })
  @ApiResponse({ status: 200, description: 'Paginated notifications', type: PaginatedNotificationsResponseDto })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  async findAll(
    @CurrentUser('sub') userId: string,
    @Query('page') page = 1,
    @Query('pageSize') pageSize = 20,
  ) {
    return this.notificationsService.findAll(userId, page, pageSize);
  }

  /**
   * PATCH /api/v1/notifications/:id/read — Mark notification as read
   */
  @Patch(':id/read')
  @ApiOperation({ summary: 'Mark a notification as read', description: 'Sets the readAt timestamp on a notification. The notification must belong to the authenticated user.' })
  @ApiParam({ name: 'id', type: String, format: 'uuid', description: 'Notification UUID' })
  @ApiResponse({ status: 200, description: 'Notification marked as read', type: NotificationResponseDto })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 404, description: 'Notification not found or belongs to another user' })
  async markAsRead(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('sub') userId: string,
  ) {
    return this.notificationsService.markAsRead(id, userId);
  }

  /**
   * POST /api/v1/notifications/mark-all-read — Mark all as read
   */
  @Post('mark-all-read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Mark all notifications as read', description: 'Bulk-marks all unread notifications for the authenticated user as read. Returns the count of notifications updated.' })
  @ApiResponse({ status: 200, description: 'All notifications marked as read', type: MarkAllReadResponseDto })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  async markAllAsRead(@CurrentUser('sub') userId: string) {
    return this.notificationsService.markAllAsRead(userId);
  }

  /**
   * GET /api/v1/notifications/unread-count — Get unread count
   */
  @Get('unread-count')
  @ApiOperation({ summary: 'Get unread notification count', description: 'Returns the number of unread notifications for the authenticated user. Useful for displaying badge counts in the UI.' })
  @ApiResponse({ status: 200, description: 'Unread count', type: UnreadCountResponseDto })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  async getUnreadCount(@CurrentUser('sub') userId: string) {
    return this.notificationsService.getUnreadCount(userId);
  }
}
