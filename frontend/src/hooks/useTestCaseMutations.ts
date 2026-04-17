import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { UseMutationResult } from '@tanstack/react-query';
import { testCasesService } from '@/services/test-cases.service';
import { queryKeys } from '@/config/query-keys.config';
import type { TestCase, TestCaseUpdatePayload } from '@/types/test-case.types';

export const useApproveTestCase = (): UseMutationResult<TestCase, Error, string> => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => testCasesService.approve(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.testCases.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all });
    },
  });
};

export const useRejectTestCase = (): UseMutationResult<TestCase, Error, { id: string; reason: string }> => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, reason }) => testCasesService.reject(id, reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.testCases.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all });
    },
  });
};

export const useRegenerateTestCase = (): UseMutationResult<unknown, Error, string> => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => testCasesService.regenerate(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.testCases.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.generationQueue.all });
    },
  });
};

export const useEditTestCase = (): UseMutationResult<TestCase, Error, { id: string } & Partial<TestCaseUpdatePayload>> => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, ...payload }) => testCasesService.update(id, payload as TestCaseUpdatePayload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.testCases.all });
    },
  });
};