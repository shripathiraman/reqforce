/**
 * Test Cases Service
 * Handles test case CRUD and approval operations
 */

import { apiClient } from './api.client';
import { endpoints } from '@/config/api.config';
import type { TestCase, TestCaseFilters, TestCaseUpdatePayload } from '@/types/test-case.types';
import type { PaginatedResponse } from '@/types/api.types';

export const testCasesService = {
  /**
   * Get paginated list of test cases with filters
   */
  list: async (filters?: TestCaseFilters): Promise<PaginatedResponse<TestCase>> => {
    const response = await apiClient.get<PaginatedResponse<TestCase>>(endpoints.testCases.list, {
      params: filters,
    });
    return response.data;
  },

  /**
   * Get test case by ID
   */
  getById: async (id: string): Promise<TestCase> => {
    const response = await apiClient.get<TestCase>(endpoints.testCases.detail(id));
    const data = response.data;
    return {
      ...data,
      steps: data.steps ?? [],
      tags: data.tags ?? [],
      prerequisites: data.prerequisites ?? [],
    };
  },

  /**
   * Create a new test case
   */
  create: async (data: Partial<TestCase>): Promise<TestCase> => {
    const response = await apiClient.post<TestCase>(endpoints.testCases.create, data);
    return response.data;
  },

  /**
   * Update test case
   */
  update: async (id: string, payload: TestCaseUpdatePayload): Promise<TestCase> => {
    const response = await apiClient.patch<TestCase>(endpoints.testCases.update(id), payload);
    return response.data;
  },

  /**
   * Delete test case
   */
  delete: async (id: string): Promise<void> => {
    await apiClient.delete(endpoints.testCases.delete(id));
  },

  /**
   * Approve test case
   */
  approve: async (id: string): Promise<TestCase> => {
    const response = await apiClient.post<TestCase>(endpoints.testCases.approve(id), {
      approvalStatus: 'approved',
    });
    return response.data;
  },

  /**
   * Reject test case with reason
   */
  reject: async (id: string, reason: string): Promise<TestCase> => {
    const response = await apiClient.post<TestCase>(endpoints.testCases.reject(id), {
      reason,
    });
    return response.data;
  },

  /**
   * Regenerate a test case
   */
  regenerate: async (id: string): Promise<TestCase> => {
    const response = await apiClient.post<TestCase>(endpoints.testCases.regenerate(id));
    return response.data;
  },

  /**
   * Bulk approve test cases
   */
  bulkAction: async (
    testCaseIds: string[],
    action: 'approve' | 'reject' | 'regenerate',
    reason?: string,
  ): Promise<TestCase[]> => {
    const response = await apiClient.post<TestCase[]>(endpoints.testCases.bulkAction, {
      testCaseIds,
      action,
      reason,
    });
    return response.data;
  },
};
