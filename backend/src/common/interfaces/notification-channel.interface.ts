/**
 * Notification Channel Interface
 *
 * Pluggable notification delivery channels (per backend.md Section 10.1).
 * Each channel handles delivering notifications through a specific medium.
 *
 * Stage 1: InAppChannel (WebSocket + database)
 * Stage 2: + EmailChannel, SlackChannel
 */

export enum NotificationType {
  TICKET_DETECTED = 'ticket_detected',
  GENERATION_COMPLETE = 'generation_complete',
  GENERATION_FAILED = 'generation_failed',
  APPROVAL_NEEDED = 'approval_needed',
  BUDGET_ALERT = 'budget_alert',
  EXPORT_READY = 'export_ready',
}

export interface NotificationPayload {
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  metadata?: Record<string, any>;
}

export interface INotificationChannel {
  /** Channel name (e.g., 'in-app', 'email', 'slack') */
  readonly channelName: string;

  /** Send a notification through this channel */
  send(payload: NotificationPayload): Promise<void>;

  /** Send a notification to multiple users */
  sendBulk(payloads: NotificationPayload[]): Promise<void>;

  /** Check if the channel is healthy/available */
  healthCheck(): Promise<boolean>;
}
