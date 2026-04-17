import { useQuery } from '@tanstack/react-query';
import type { UseQueryResult } from '@tanstack/react-query';
import { dashboardService } from '@/services';
import { queryKeys } from '@/config/query-keys.config';
import type {
  DashboardData,
  TokenUsageData,
  ActivityItem,
  KpiSummary,
  QueueHealth,
  RecentTestCase,
  ExportStatusData,
} from '@/types/dashboard.types';

export const useDashboard = (
  filters?: unknown,
  enabled: boolean = true
): UseQueryResult<DashboardData> => {
  return useQuery({
    queryKey: queryKeys.dashboard.list(filters),
    queryFn: () => dashboardService.getDashboardData(),
    enabled,
    staleTime: 30 * 1000,
    gcTime: 10 * 60 * 1000,
  });
};

export const useDashboardSummary = (): UseQueryResult<KpiSummary> => {
  return useQuery({
    queryKey: queryKeys.dashboard.summary,
    queryFn: () => dashboardService.getSummary(),
    staleTime: 30 * 1000,
    gcTime: 5 * 60 * 1000,
  });
};

export const useDashboardTokenUsage = (): UseQueryResult<TokenUsageData[]> => {
  return useQuery({
    queryKey: queryKeys.dashboard.tokenUsageTrend(),
    queryFn: () => dashboardService.getTokenUsageTrend(),
    staleTime: 2 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
  });
};

export const useDashboardActivity = (): UseQueryResult<ActivityItem[]> => {
  return useQuery({
    queryKey: queryKeys.dashboard.activity(),
    queryFn: () => dashboardService.getActivity(),
    staleTime: 1 * 60 * 1000,
    gcTime: 5 * 60 * 1000,
  });
};

export const useDashboardQueueHealth = (): UseQueryResult<QueueHealth> => {
  return useQuery({
    queryKey: queryKeys.dashboard.queueHealth(),
    queryFn: () => dashboardService.getQueueHealth(),
    staleTime: 30 * 1000,
    gcTime: 2 * 60 * 1000,
  });
};

export const useDashboardRecentTestCases = (): UseQueryResult<RecentTestCase[]> => {
  return useQuery({
    queryKey: queryKeys.dashboard.recentTestCases(),
    queryFn: () => dashboardService.getRecentTestCases(),
    staleTime: 1 * 60 * 1000,
    gcTime: 5 * 60 * 1000,
  });
};

export const useDashboardExportStatus = (): UseQueryResult<ExportStatusData> => {
  return useQuery({
    queryKey: queryKeys.dashboard.exportStatus(),
    queryFn: () => dashboardService.getExportStatus(),
    staleTime: 1 * 60 * 1000,
    gcTime: 5 * 60 * 1000,
  });
};
