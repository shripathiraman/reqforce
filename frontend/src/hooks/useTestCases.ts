/**
 * Test Cases Query Hooks
 * TanStack Query hooks for test case management
 */

import { useQuery } from '@tanstack/react-query';
import type { UseQueryResult } from '@tanstack/react-query';
import { testCasesService } from '@/services/test-cases.service';
import { queryKeys } from '@/config/query-keys.config';
import type { TestCase, TestCaseFilters } from '@/types/test-case.types';
import type { PaginatedResponse } from '@/types/api.types';

/**
 * Hook to fetch test cases with filters
 */
export const useTestCases = (
  filters?: TestCaseFilters
): UseQueryResult<PaginatedResponse<TestCase>> => {
  return useQuery({
    queryKey: queryKeys.testCases.list(filters),
    queryFn: () => testCasesService.list(filters),
    staleTime: 2 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
  });
};

/**
 * Hook to fetch test case by ID
 */
export const useTestCase = (
  testCaseId: string,
  enabled: boolean = true
): UseQueryResult<TestCase> => {
  return useQuery({
    queryKey: queryKeys.testCases.detail(testCaseId),
    queryFn: () => testCasesService.getById(testCaseId),
    enabled: enabled && !!testCaseId,
    staleTime: 2 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
  });
};

/**
 * Hook to fetch test case execution history
 */
export const useTestCaseHistory = (testCaseId: string): UseQueryResult<unknown[]> => {
  return useQuery({
    queryKey: [...queryKeys.testCases.detail(testCaseId), 'history'],
    queryFn: async () => {
      // Execution history endpoint not yet available in backend
      return [];
    },
    enabled: !!testCaseId,
    staleTime: 2 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
  });
};
