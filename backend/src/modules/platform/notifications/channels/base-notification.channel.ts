import { INotificationChannel, NotificationPayload } from '../../../../common/interfaces/notification-channel.interface';

/**
 * Base Notification Channel
 *
 * Abstract base class for notification delivery channels.
 *
 * Stage 1: InAppChannel
 * Stage 2: + EmailChannel, SlackChannel
 */
export abstract class BaseNotificationChannel implements INotificationChannel {
  abstract readonly channelName: string;

  abstract send(payload: NotificationPayload): Promise<void>;

  async sendBulk(payloads: NotificationPayload[]): Promise<void> {
    for (const payload of payloads) {
      await this.send(payload);
    }
  }

  abstract healthCheck(): Promise<boolean>;
}
