import { apiClient } from './api.client';
import { endpoints } from '@/config/api.config';
import type {
  DashboardStats,
  ActivityItem,
  TokenUsageData,
  DashboardData,
  KpiSummary,
  QueueHealth,
  RecentTestCase,
  ExportStatusData,
} from '@/types/dashboard.types';

type BackendDashboardResponse = {
  testCases?: {
    total?: number;
    approvalRate?: number;
    byStatus?: Record<string, number>;
  };
  tickets?: {
    total?: number;
  };
  budget?: {
    monthlyBudget?: number;
    monthlyLimit?: number;
    monthlyUsed?: number;
    spent?: number;
    usagePercentage?: number;
    percentage?: number;
    alertThreshold?: number;
  };
  tokenUsage?: Array<{
    date?: string;
    day?: string;
    inputTokens?: number;
    inputUncachedTokens?: number;
    inputCachedTokens?: number;
    cacheWriteInputTokens?: number;
    inputAudioTokens?: number;
    outputTokens?: number;
    outputAudioTokens?: number;
    totalTokens?: number;
    calls?: number;
    model?: string;
    project?: string;
    costEur?: number;
    costEuro?: number;
    cost?: number;
  }>;
};

const toStats = (data: BackendDashboardResponse): DashboardStats => {
  const byStatus = data.testCases?.byStatus ?? {};
  const approved = byStatus.APPROVED ?? byStatus.approved ?? 0;
  const rejected = byStatus.REJECTED ?? byStatus.rejected ?? 0;
  const pendingReview = byStatus.PENDING_REVIEW ?? byStatus.pending_review ?? byStatus.PENDING ?? 0;

  return {
    ticketsFetched: {
      total: data.tickets?.total ?? 0,
      thisWeek: 0,
    },
    testCasesGenerated: {
      total: data.testCases?.total ?? 0,
      thisMonth: data.testCases?.total ?? 0,
      pendingReview,
    },
    approvalRate: {
      approved,
      rejected,
      percentApproved: Number(data.testCases?.approvalRate ?? 0),
    },
    budgetUsage: {
      spent: Number(data.budget?.spent ?? data.budget?.monthlyUsed ?? 0),
      limit: Number(data.budget?.monthlyLimit ?? data.budget?.monthlyBudget ?? 0),
      percentUsed: Number(data.budget?.percentage ?? data.budget?.usagePercentage ?? 0),
      currency: 'EUR',
    },
  };
};

const normalizeTokenUsage = (data: BackendDashboardResponse): TokenUsageData[] => {
  if (!Array.isArray(data.tokenUsage)) {
    return [];
  }

  return data.tokenUsage
    .map((entry) => ({
      date: String(entry.date ?? entry.day ?? ''),
      inputTokens: Number(entry.inputTokens ?? 0),
      inputUncachedTokens:
        entry.inputUncachedTokens !== undefined ? Number(entry.inputUncachedTokens) : undefined,
      inputCachedTokens:
        entry.inputCachedTokens !== undefined ? Number(entry.inputCachedTokens) : undefined,
      cacheWriteInputTokens:
        entry.cacheWriteInputTokens !== undefined ? Number(entry.cacheWriteInputTokens) : undefined,
      inputAudioTokens:
        entry.inputAudioTokens !== undefined ? Number(entry.inputAudioTokens) : undefined,
      outputTokens: Number(entry.outputTokens ?? 0),
      outputAudioTokens:
        entry.outputAudioTokens !== undefined ? Number(entry.outputAudioTokens) : undefined,
      totalTokens: entry.totalTokens !== undefined ? Number(entry.totalTokens) : undefined,
      calls: entry.calls !== undefined ? Number(entry.calls) : undefined,
      model: entry.model,
      project: entry.project,
      costEur: Number(entry.costEur ?? entry.costEuro ?? entry.cost ?? 0),
    }))
    .filter((entry) => entry.date.length > 0);
};

export const dashboardService = {
  getStats: async (): Promise<DashboardStats> => {
    const response = await apiClient.get<BackendDashboardResponse>(endpoints.dashboard.stats);
    return toStats(response.data);
  },

  getSummary: async (): Promise<KpiSummary> => {
    const response = await apiClient.get<KpiSummary>(endpoints.dashboard.summary);
    return response.data;
  },

  getActivity: async (limit = 20): Promise<ActivityItem[]> => {
    const response = await apiClient.get<ActivityItem[]>(endpoints.dashboard.activity, {
      params: { limit },
    });
    return response.data;
  },

  getTokenUsage: async (days = 30): Promise<TokenUsageData[]> => {
    void days;
    const response = await apiClient.get<BackendDashboardResponse>(endpoints.dashboard.stats);
    return normalizeTokenUsage(response.data);
  },

  getTokenUsageTrend: async (days = 30): Promise<TokenUsageData[]> => {
    const response = await apiClient.get<TokenUsageData[]>(endpoints.dashboard.tokenUsageTrend, {
      params: { days },
    });
    return response.data;
  },

  getQueueHealth: async (): Promise<QueueHealth> => {
    const response = await apiClient.get<QueueHealth>(endpoints.dashboard.queueHealth);
    return response.data;
  },

  getRecentTestCases: async (limit = 10): Promise<RecentTestCase[]> => {
    const response = await apiClient.get<RecentTestCase[]>(endpoints.dashboard.recentTestCases, {
      params: { limit },
    });
    return response.data;
  },

  getExportStatus: async (limit = 10): Promise<ExportStatusData> => {
    const response = await apiClient.get<ExportStatusData>(endpoints.dashboard.exportStatus, {
      params: { limit },
    });
    return response.data;
  },

  getDashboardData: async (): Promise<DashboardData> => {
    const response = await apiClient.get<BackendDashboardResponse>(endpoints.dashboard.stats);
    return {
      stats: toStats(response.data),
      activity: [],
      tokenUsage: normalizeTokenUsage(response.data),
    };
  },
};
