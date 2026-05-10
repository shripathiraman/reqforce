import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Notification, NotificationType } from './entities/notification.entity';
import { InAppChannel } from './channels/in-app.channel';
import { NotificationsGateway } from './notifications.gateway';
import { NotificationPayload, NotificationType as NotifType } from '../../../common/interfaces/notification-channel.interface';

/**
 * Notifications Service
 *
 * Creates, delivers, and manages notifications (per backend.md Section 3.7).
 * Persists to DB via InAppChannel and pushes in real-time via WebSocket gateway.
 */
@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    @InjectRepository(Notification)
    private readonly notificationRepository: Repository<Notification>,
    private readonly inAppChannel: InAppChannel,
    private readonly gateway: NotificationsGateway,
  ) {}

  /**
   * Create and deliver a notification.
   */
  async send(
    userId: string,
    type: NotificationType,
    title: string,
    message: string,
    metadata?: Record<string, any>,
  ): Promise<Notification> {
    // Persist via in-app channel
    const payload: NotificationPayload = {
      userId,
      type: type as unknown as NotifType,
      title,
      message,
      metadata,
    };
    await this.inAppChannel.send(payload);

    // Fetch the created notification for WebSocket push
    const notification = await this.notificationRepository.findOne({
      where: { userId, title },
      order: { createdAt: 'DESC' },
    });

    // Push via WebSocket
    if (notification) {
      this.gateway.sendToUser(userId, notification);
    }

    this.logger.log(`Notification sent to ${userId}: ${title}`);
    return notification!;
  }

  /**
   * Send notification to multiple users.
   */
  async sendToUsers(
    userIds: string[],
    type: NotificationType,
    title: string,
    message: string,
    metadata?: Record<string, any>,
  ): Promise<void> {
    for (const userId of userIds) {
      await this.send(userId, type, title, message, metadata);
    }
  }

  /**
   * List notifications for a user (paginated).
   */
  async findAll(userId: string, page = 1, pageSize = 20) {
    const [data, total] = await this.notificationRepository.findAndCount({
      where: { userId },
      order: { createdAt: 'DESC' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    });

    return {
      data,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    };
  }

  /**
   * Mark a single notification as read.
   */
  async markAsRead(id: string, userId: string): Promise<Notification> {
    const notification = await this.notificationRepository.findOne({
      where: { id, userId },
    });

    if (!notification) {
      throw new NotFoundException(`Notification ${id} not found`);
    }

    notification.isRead = true;
    notification.readAt = new Date();

    return this.notificationRepository.save(notification);
  }

  /**
   * Mark all notifications as read for a user.
   */
  async markAllAsRead(userId: string): Promise<{ updated: number }> {
    const result = await this.notificationRepository
      .createQueryBuilder()
      .update(Notification)
      .set({ isRead: true, readAt: new Date() })
      .where('user_id = :userId AND is_read = false', { userId })
      .execute();

    return { updated: result.affected || 0 };
  }

  /**
   * Get unread notification count for a user.
   */
  async getUnreadCount(userId: string): Promise<{ count: number }> {
    const count = await this.notificationRepository.count({
      where: { userId, isRead: false },
    });

    return { count };
  }
}
