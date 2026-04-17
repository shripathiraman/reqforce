import { useQuery } from '@tanstack/react-query';
import type { UseQueryResult } from '@tanstack/react-query';
import { apiClient } from '@/services/api.client';
import { queryKeys } from '@/config/query-keys.config';
import type { PaginatedTokenUsageResponseDto, TokenUsageSummaryDto } from '@/types/token-usage.types';

export const useTokenUsageList = (filters: {
  page?: number;
  limit?: number;
  startDate?: string;
  endDate?: string;
  provider?: string;
  actionType?: string;
  status?: string;
}): UseQueryResult<PaginatedTokenUsageResponseDto> => {
  return useQuery({
    queryKey: queryKeys.tokenUsage.list(filters),
    queryFn: async () => {
      const params = new URLSearchParams();
      if (filters.page) params.append('page', String(filters.page));
      if (filters.limit) params.append('limit', String(filters.limit));
      if (filters.startDate) params.append('startDate', filters.startDate);
      if (filters.endDate) params.append('endDate', filters.endDate);
      if (filters.provider) params.append('provider', filters.provider);
      if (filters.actionType) params.append('actionType', filters.actionType);
      if (filters.status) params.append('status', filters.status);

      const response = await apiClient.get<PaginatedTokenUsageResponseDto>(
        `/token-usage?${params.toString()}`,
      );
      return response.data;
    },
    staleTime: 30 * 1000, // 30 seconds
    gcTime: 5 * 60 * 1000, // 5 minutes
  });
};

export const useTokenUsageSummary = (filters?: {
  startDate?: string;
  endDate?: string;
}): UseQueryResult<TokenUsageSummaryDto> => {
  return useQuery({
    queryKey: queryKeys.tokenUsage.summary(filters),
    queryFn: async () => {
      const params = new URLSearchParams();
      if (filters?.startDate) params.append('startDate', filters.startDate);
      if (filters?.endDate) params.append('endDate', filters.endDate);

      const response = await apiClient.get<TokenUsageSummaryDto>(
        `/token-usage/summary?${params.toString()}`,
      );
      return response.data;
    },
    staleTime: 60 * 1000, // 1 minute
    gcTime: 5 * 60 * 1000, // 5 minutes
  });
};
