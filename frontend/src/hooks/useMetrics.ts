/**
 * Metrics Query Hooks
 * TanStack Query hooks for metrics and analytics
 */

import { useQuery } from '@tanstack/react-query';
import type { UseQueryResult } from '@tanstack/react-query';
import { dashboardService } from '@/services';
import { queryKeys } from '@/config/query-keys.config';

type Metrics = unknown;
type MetricsFilter = unknown;

/**
 * Hook to fetch overall metrics
 */
export const useMetrics = (
  filter?: MetricsFilter,
  enabled: boolean = true
): UseQueryResult<Metrics> => {
  return useQuery({
    queryKey: queryKeys.metrics.overview(filter),
    queryFn: () => dashboardService.getStats(),
    enabled,
    staleTime: 1 * 60 * 1000, // 1 minute
    gcTime: 10 * 60 * 1000, // 10 minutes
    refetchInterval: 5 * 60 * 1000, // Auto-refetch every 5 minutes
  });
};

/**
 * Hook to fetch chart data
 */
export const useChartData = (chartType: string): UseQueryResult<unknown> => {
  return useQuery({
    queryKey: queryKeys.metrics.chart(chartType),
    queryFn: () => dashboardService.getStats(),
    staleTime: 2 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
  });
};

/**
 * Hook to fetch token usage metrics
 */
export const useTokenMetrics = (filter?: MetricsFilter): UseQueryResult<unknown> => {
  return useQuery({
    queryKey: queryKeys.metrics.tokens(filter),
    queryFn: () => dashboardService.getTokenUsage(),
    staleTime: 1 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
    refetchInterval: 5 * 60 * 1000,
  });
};

/**
 * Hook to fetch budget metrics
 */
export const useBudgetMetrics = (filter?: MetricsFilter): UseQueryResult<unknown> => {
  return useQuery({
    queryKey: queryKeys.metrics.budget(filter),
    queryFn: () => dashboardService.getStats(),
    staleTime: 1 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
    refetchInterval: 5 * 60 * 1000,
  });
};
