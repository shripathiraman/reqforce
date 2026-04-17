/**
 * Export Service
 * Handles test case export operations
 */

import { apiClient } from './api.client';
import { endpoints } from '@/config/api.config';
import type { ExportJob, TriggerExportPayload, ExportHistory, ExportPreviewData, ExportFilters } from '@/types/export.types';

export const exportService = {
  /**
   * Get export history
   */
  getHistory: async (page = 1, limit = 10): Promise<ExportHistory> => {
    const response = await apiClient.get<ExportHistory>(endpoints.exports.list, {
      params: { page, pageSize: limit },
    });
    return response.data;
  },

  /**
   * Trigger a new export job
   */
  triggerExport: async (payload: TriggerExportPayload): Promise<ExportJob> => {
    const response = await apiClient.post<ExportJob>(endpoints.exports.trigger, payload);
    return response.data;
  },

  /**
   * Download exported file
   */
  downloadExport: async (jobId: string): Promise<Blob> => {
    const response = await apiClient.get(endpoints.exports.download(jobId), {
      responseType: 'blob',
    });
    return response.data;
  },

  /**
   * Get export job details
   */
  getJob: async (jobId: string): Promise<ExportJob> => {
    const response = await apiClient.get<ExportJob>(endpoints.exports.jobDetail(jobId));
    return response.data;
  },

  /**
   * Delete an export job
   */
  deleteExport: async (jobId: string): Promise<void> => {
    await apiClient.delete(endpoints.exports.delete(jobId));
  },

  /**
   * Get export preview (live record count and estimates)
   */
  getPreview: async (filters: ExportFilters, format: string): Promise<ExportPreviewData> => {
    const response = await apiClient.get<ExportPreviewData>(endpoints.exports.preview, {
      params: { format, ...filters },
    });
    return response.data;
  },

  /**
   * Get distinct modules for filter dropdown
   */
  getModules: async (): Promise<string[]> => {
    const response = await apiClient.get<string[]>(endpoints.exports.modules);
    return response.data;
  },
};
