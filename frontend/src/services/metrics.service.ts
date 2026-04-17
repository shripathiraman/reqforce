/**
 * Metrics Service
 * Handles metrics and analytics data
 */

import { apiClient } from './api.client';
import { endpoints } from '@/config/api.config';

export const metricsService = {
  /**
   * Get overall metrics
   */
  getMetrics: async (filter?: unknown): Promise<unknown> => {
    const response = await apiClient.get(endpoints.dashboard.stats, {
      params: filter,
    });
    return response.data;
  },

  /**
   * Get metrics chart data
   */
  getChartData: async (
    chartType: string,
    filter?: unknown
  ): Promise<unknown> => {
    const response = await apiClient.get(
      `${endpoints.dashboard.stats}/${chartType}`,
      { params: filter }
    );
    return response.data;
  },

  /**
   * Get token usage metrics
   */
  getTokenMetrics: async (filter?: unknown): Promise<unknown> => {
    const response = await apiClient.get(endpoints.dashboard.tokenUsage, {
      params: filter,
    });
    return response.data;
  },

  /**
   * Get budget usage metrics
   */
  getBudgetMetrics: async (filter?: unknown): Promise<unknown> => {
    const response = await apiClient.get(endpoints.dashboard.stats, {
      params: filter,
    });
    return response.data;
  },

  /**
   * Export metrics data as CSV
   */
  exportMetrics: async (filter?: unknown): Promise<Blob> => {
    const response = await apiClient.get(endpoints.dashboard.stats, {
      params: filter,
      responseType: 'blob',
    });
    return response.data;
  },
};
