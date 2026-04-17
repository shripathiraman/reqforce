import { useQuery } from '@tanstack/react-query';
import type { UseQueryResult } from '@tanstack/react-query';
import { exportService } from '@/services/export.service';
import { queryKeys } from '@/config/query-keys.config';
import type { ExportHistory, ExportFilters, ExportPreviewData } from '@/types/export.types';

export const useExportHistory = (page = 1, limit = 10): UseQueryResult<ExportHistory> => {
  return useQuery({
    queryKey: [...queryKeys.exports.history(), page, limit],
    queryFn: () => exportService.getHistory(page, limit),
    staleTime: 30 * 1000,
  });
};

export const useExportPreview = (filters: ExportFilters, format: string, enabled: boolean): UseQueryResult<ExportPreviewData> => {
  return useQuery({
    queryKey: [...queryKeys.exports.preview(filters as Record<string, unknown>), format],
    queryFn: () => exportService.getPreview(filters, format),
    staleTime: 10 * 1000,
    enabled,
  });
};

export const useExportModules = (): UseQueryResult<string[]> => {
  return useQuery({
    queryKey: queryKeys.exports.modules(),
    queryFn: () => exportService.getModules(),
    staleTime: 60 * 1000,
  });
};