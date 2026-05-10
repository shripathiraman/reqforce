import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BaseNotificationChannel } from './base-notification.channel';
import { NotificationPayload } from '../../../../common/interfaces/notification-channel.interface';
import { Notification, NotificationType } from '../entities/notification.entity';

/**
 * In-App Notification Channel
 *
 * Stores notifications in PostgreSQL and pushes via WebSocket (Stage 1).
 * Per backend.md Section 10.1.
 */
@Injectable()
export class InAppChannel extends BaseNotificationChannel {
  readonly channelName = 'in-app';
  private readonly logger = new Logger(InAppChannel.name);

  constructor(
    @InjectRepository(Notification)
    private readonly notificationRepository: Repository<Notification>,
  ) {
    super();
  }

  async send(payload: NotificationPayload): Promise<void> {
    const notification = this.notificationRepository.create({
      userId: payload.userId,
      type: payload.type as NotificationType,
      title: payload.title,
      message: payload.message,
      metadata: payload.metadata || null,
      isRead: false,
    });

    await this.notificationRepository.save(notification);

    this.logger.debug({
      message: `In-app notification created`,
      userId: payload.userId,
      type: payload.type,
      title: payload.title,
    });
  }

  async healthCheck(): Promise<boolean> {
    return true;
  }
}
