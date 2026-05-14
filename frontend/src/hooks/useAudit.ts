import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/services/api.client';
import { endpoints } from '@/config/api.config';
import { queryKeys } from '@/config/query-keys.config';
import type { AuditFilters, AuditLogsResponse, AuditStats, AuditLog } from '@/types/audit.types';

export function useAuditLogs(filters: AuditFilters) {
  return useQuery({
    queryKey: queryKeys.audit.logs(filters),
    queryFn: async () => {
      const params = new URLSearchParams();
      if (filters.page) params.set('page', String(filters.page));
      if (filters.pageSize) params.set('pageSize', String(filters.pageSize));
      if (filters.userId) params.set('userId', filters.userId);
      if (filters.userRole) params.set('userRole', filters.userRole);
      if (filters.actionType) params.set('actionType', filters.actionType);
      if (filters.entityType) params.set('entityType', filters.entityType);
      if (filters.search) params.set('search', filters.search);
      if (filters.startDate) params.set('startDate', filters.startDate);
      if (filters.endDate) params.set('endDate', filters.endDate);
      if (filters.sortBy) params.set('sortBy', filters.sortBy);
      if (filters.sortOrder) params.set('sortOrder', filters.sortOrder);
      const response = await apiClient.get<AuditLogsResponse>(
        `${endpoints.audit.logs}?${params.toString()}`,
      );
      return response.data;
    },
    staleTime: 30 * 1000,
    gcTime: 5 * 60 * 1000,
  });
}

export function useAuditStats(entityType?: string) {
  return useQuery({
    queryKey: queryKeys.audit.stats(entityType),
    queryFn: async () => {
      const url = entityType
        ? `${endpoints.audit.stats}?entityType=${entityType}`
        : endpoints.audit.stats;
      const response = await apiClient.get<AuditStats>(url);
      return response.data;
    },
    staleTime: 60 * 1000,
    gcTime: 5 * 60 * 1000,
  });
}

export function useAuditDetail(id: string | null) {
  return useQuery({
    queryKey: queryKeys.audit.detail(id || ''),
    queryFn: async () => {
      const response = await apiClient.get<AuditLog>(endpoints.audit.detail(id!));
      return response.data;
    },
    enabled: !!id,
  });
}
