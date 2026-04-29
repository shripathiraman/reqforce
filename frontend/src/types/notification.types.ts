/**
 * Notification related types
 */

export type NotificationType = 
  | 'ticket_detected'
  | 'generation_complete'
  | 'generation_failed'
  | 'approval_needed'
  | 'test_case_approved'
  | 'test_case_rejected'
  | 'budget_alert'
  | 'export_ready'
  | 'parsing_failed'
  | 'scoring_failed'
  | 'review_required'
  | 'ticket_rejected';

export interface Notification {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  description?: string;
  severity?: 'info' | 'warning' | 'critical';
  isRead: boolean;
  actionUrl?: string;
  actionLabel?: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
  readAt?: string;
}

export interface NotificationFilters {
  type?: NotificationType;
  isRead?: boolean;
  severity?: string;
  page?: number;
  limit?: number;
}

export interface NotificationQuery {
  unreadOnly?: boolean;
  limit?: number;
}

export interface NotificationPreferences {
  userId: string;
  emailNotifications: boolean;
  inAppNotifications: boolean;
  slackNotifications: boolean;
  budgetAlerts: boolean;
  generationCompleteAlerts: boolean;
  dailyDigest: boolean;
}
