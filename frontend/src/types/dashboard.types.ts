/**
 * Dashboard and analytics related types
 */

import type { BudgetStats } from '@/types/budget';

export interface StatCard {
  label: string;
  value: string | number;
  subValue?: string;
  icon?: string;
  trend?: 'up' | 'down' | 'neutral';
  trendPercent?: number;
  color?: 'green' | 'blue' | 'yellow' | 'red';
}

export interface DashboardStats {
  ticketsFetched: {
    total: number;
    thisWeek: number;
  };
  testCasesGenerated: {
    total: number;
    thisMonth: number;
    pendingReview: number;
  };
  approvalRate: {
    approved: number;
    rejected: number;
    percentApproved: number;
  };
  budgetUsage: {
    spent: number;
    limit: number;
    percentUsed: number;
    currency: string;
  };
}

export interface KpiSummary {
  ticketsFetched: { total: number; thisWeek: number };
  testCasesGenerated: { total: number; pendingReview: number };
  approvalRate: { approved: number; rejected: number; percentApproved: number };
  budget: BudgetStats;
  // Backward compatibility during transition while some responses still return budgetUsage
  budgetUsage?: { spent: number; limit: number; percentUsed: number; currency: string };
  pipeline: { queued: number; processing: number; completed: number; failed: number };
  /** Pre-computed time-saved stats — optional; frontend derives from testCasesGenerated.total if absent */
  timeSaved?: {
    totalTestCases: number;
    minutesPerCase: number;
    totalMinutes: number;
    totalHours: number;
  };
}

export interface ActivityItem {
  id: string;
  userId: string;
  userName: string;
  action: 'generated' | 'approved' | 'rejected' | 'exported' | 'regenerated' | 'created' | string;
  target: string;
  targetId: string;
  entityType?: string;
  entityId?: string;
  details?: string;
  timestamp: string;
  icon?: string;
}

export interface TokenUsageData {
  date: string;
  inputTokens: number;
  outputTokens: number;
  costEur: number;
  costEuro?: number;
  cost?: number;
  inputUncachedTokens?: number;
  inputCachedTokens?: number;
  cacheWriteInputTokens?: number;
  inputAudioTokens?: number;
  outputAudioTokens?: number;
  totalTokens?: number;
  calls?: number;
  model?: string;
  project?: string;
}

export interface QueueHealth {
  queued: number;
  processing: number;
  completed: number;
  failed: number;
  cancelled: number;
  averageDurationSeconds: number;
  recentFailures: Array<{
    id: string;
    ticketId: string;
    error: string | null;
    createdAt: string;
  }>;
}

export interface RecentTestCase {
  id: string;
  testCaseId: string;
  ticketId: string;
  title: string;
  module: string | null;
  type: string;
  priority: string;
  status: string;
  createdAt: string;
}

export interface ExportStatusItem {
  id: string;
  format: string;
  status: string;
  testCaseCount: number;
  fileName: string | null;
  errorMessage: string | null;
  completedAt: string | null;
  createdAt: string;
}

export interface ExportStatusData {
  recent: ExportStatusItem[];
  totals: {
    completed: number;
    failed: number;
    queued: number;
    processing: number;
  };
}

export interface DashboardData {
  stats: DashboardStats;
  activity: ActivityItem[];
  tokenUsage: TokenUsageData[];
}

export interface ActionTypeBreakdown {
  cost: number;
  percent: number;
}
