/**
 * Application-wide constants and enumerations
 */

import type { UserRole } from '@/types/user.types';
import type { TestCaseType, TestCaseStatus, TestCasePriority } from '@/types/test-case.types';
import type { GenerationStatus, GenerationStage } from '@/types/generation.types';
import type { NotificationType } from '@/types/notification.types';

// User Roles
export const USER_ROLES: UserRole[] = ['admin', 'qa_lead', 'qa_tester', 'viewer'];

/** The API still has the codes from before the roles were renamed. */
export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Admin',
  qa_lead: 'Lead BA',
  qa_tester: 'BA / QA',
  viewer: 'Viewer',
};

// Test Case Types
export const TEST_CASE_TYPES: TestCaseType[] = ['positive', 'negative', 'boundary', 'edge_case'];

export const TEST_CASE_TYPE_LABELS: Record<TestCaseType, string> = {
  positive: 'Positive',
  negative: 'Negative',
  boundary: 'Boundary',
  edge_case: 'Edge Case',
};

export const TEST_CASE_TYPE_COLORS: Record<TestCaseType, string> = {
  positive: 'green',
  negative: 'red',
  boundary: 'yellow',
  edge_case: 'purple',
};

// Test Case Status
export const TEST_CASE_STATUSES: TestCaseStatus[] = ['pending_review', 'approved', 'rejected', 'archived'];

export const TEST_CASE_STATUS_LABELS: Record<TestCaseStatus, string> = {
  pending_review: 'Pending Review',
  approved: 'Approved',
  rejected: 'Rejected',
  archived: 'Archived',
};

export const TEST_CASE_STATUS_COLORS: Record<TestCaseStatus, string> = {
  pending_review: 'yellow',
  approved: 'green',
  rejected: 'red',
  archived: 'gray',
};

// Test Case Priority
export const TEST_CASE_PRIORITIES: TestCasePriority[] = ['high', 'medium', 'low'];

export const TEST_CASE_PRIORITY_LABELS: Record<TestCasePriority, string> = {
  high: 'High',
  medium: 'Medium',
  low: 'Low',
};

export const TEST_CASE_PRIORITY_COLORS: Record<TestCasePriority, string> = {
  high: 'red',
  medium: 'yellow',
  low: 'green',
};

// Generation Status
export const GENERATION_STATUSES: GenerationStatus[] = ['queued', 'processing', 'completed', 'failed', 'cancelled'];

export const GENERATION_STATUS_LABELS: Record<GenerationStatus, string> = {
  queued: 'Queued',
  processing: 'Processing',
  completed: 'Completed',
  failed: 'Failed',
  cancelled: 'Cancelled',
};

// Generation Stages
export const GENERATION_STAGES: GenerationStage[] = [
  'queued',
  'parsing',
  'auto-parsing',
  'starting',
  'budget_check',
  'building_prompt',
  'generating',
  'generating_positive',
  'generating_negative',
  'generating_boundary',
  'generating_edge_case',
  'validating',
  'storing',
  'formatting',
  'completed',
  'failed',
  'complete',
];

export const GENERATION_STAGE_LABELS: Record<string, string> = {
  queued: 'Queued',
  parsing: 'Parsing',
  'auto-parsing': 'Auto Parsing',
  starting: 'Starting',
  budget_check: 'Budget Check',
  building_prompt: 'Building Prompt',
  generating: 'Generating',
  generating_positive: 'Positive',
  generating_negative: 'Negative',
  generating_boundary: 'Boundary',
  generating_edge_case: 'Edge Case',
  validating: 'Validating',
  storing: 'Storing',
  formatting: 'Formatting',
  completed: 'Completed',
  failed: 'Failed',
  complete: 'Complete',
};

// Notification Types
export const NOTIFICATION_TYPES: NotificationType[] = [
  'ticket_detected',
  'generation_complete',
  'generation_failed',
  'approval_needed',
  'test_case_approved',
  'test_case_rejected',
  'budget_alert',
  'export_ready',
];

export const NOTIFICATION_TYPE_LABELS: Record<NotificationType, string> = {
  ticket_detected: 'Ticket Detected',
  generation_complete: 'Generation Complete',
  generation_failed: 'Generation Failed',
  approval_needed: 'Approval Needed',
  test_case_approved: 'Test Case Approved',
  test_case_rejected: 'Test Case Rejected',
  budget_alert: 'Budget Alert',
  export_ready: 'Export Ready',
};

// Pagination
export const DEFAULT_PAGE_SIZE = 10;
export const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];

// Timeout values (in ms)
export const TOAST_AUTO_CLOSE_DURATION = 4000;
export const DEBOUNCE_DELAY = 300;
export const POLLING_INTERVAL = 30000; // 30 seconds

// Currency
export const CURRENCY = 'EUR';
export const CURRENCY_SYMBOL = '€';

// Feature Flags
export const FEATURE_FLAGS = {
  chatbot: true,
  inAppNotifications: true,
  exportCsv: true,
  exportJson: true,
  exportExcel: true,
  jiraWebhooks: true,
  batchGeneration: false,
  parallelGeneration: false,
  repositorySync: false,
  emailNotifications: false,
  slackNotifications: false,
  ragChat: false,
  qualityScoring: false,
  advancedAnalytics: false,
  feedbackLoops: false,
} as const;
