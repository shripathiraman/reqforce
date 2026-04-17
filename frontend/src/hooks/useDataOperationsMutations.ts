/**
 * Data Operations Mutation Hooks
 * TanStack Query mutations for export and test case operations
 */

import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { UseMutationResult } from '@tanstack/react-query';
import { exportService } from '@/services/export.service';
import { testCasesService } from '@/services/test-cases.service';
import { queryKeys } from '@/config/query-keys.config';
import type { ExportFormat, TriggerExportPayload, ExportJob } from '@/types/export.types';

/**
 * Hook for exporting data (general)
 */
export const useExportData = (): UseMutationResult<ExportJob, Error, TriggerExportPayload> => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: TriggerExportPayload) => exportService.triggerExport(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.exports.history() });
    },
  });
};

/**
 * Hook for exporting test cases
 */
export const useExportTestCases = (): UseMutationResult<ExportJob, Error, { format?: ExportFormat }> => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ format = 'csv' }: { format?: ExportFormat }) =>
      exportService.triggerExport({ format }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.exports.history() });
    },
  });
};

/**
 * Hook for exporting metrics report
 */
export const useExportMetricsReport = (): UseMutationResult<Blob, Error, { format?: ExportFormat }> => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ format = 'csv' }: { format?: ExportFormat }) => {
      const job = await exportService.triggerExport({ format, config: { includeMetadata: true, includeCost: true } });
      return exportService.downloadExport(job.id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.exports.history() });
    },
  });
};

/**
 * Hook for exporting audit log
 */
export const useExportAuditLog = (): UseMutationResult<Blob, Error, { format?: ExportFormat }> => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ format = 'csv' }: { format?: ExportFormat }) => {
      const job = await exportService.triggerExport({ format, config: { includeMetadata: true } });
      return exportService.downloadExport(job.id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.exports.history() });
    },
  });
};

/**
 * Hook for deleting an export job
 */
export const useDeleteExport = (): UseMutationResult<void, Error, string> => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (jobId: string) => exportService.deleteExport(jobId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.exports.history() });
    },
  });
};

/**
 * Hook for running/regenerating a test case
 */
export const useRunTestCase = (): UseMutationResult<unknown, Error, string> => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (testCaseId: string) => testCasesService.regenerate(testCaseId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.testCases.all });
    },
  });
};
