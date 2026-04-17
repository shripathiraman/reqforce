import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { UseMutationResult, UseQueryResult } from '@tanstack/react-query';
import { generationService } from '@/services/generation.service';
import { queryKeys } from '@/config/query-keys.config';
import type { GenerationJob, GenerationQueueFilters, GenerationQueueStats, TriggerGenerationPayload } from '@/types/generation.types';
import type { PaginatedResponse } from '@/types/api.types';

export const useGenerationQueue = (
  filters?: GenerationQueueFilters,
): UseQueryResult<PaginatedResponse<GenerationJob>> => {
  return useQuery({
    queryKey: queryKeys.generationQueue.list(filters),
    queryFn: () => generationService.getQueue(filters),
    staleTime: 5 * 1000,
    refetchInterval: 5 * 1000,
  });
};

export const useGenerationQueueStats = (): UseQueryResult<GenerationQueueStats> => {
  return useQuery({
    queryKey: queryKeys.generationQueue.stats(),
    queryFn: () => generationService.getQueueStats(),
    staleTime: 15 * 1000,
    refetchInterval: 30 * 1000,
  });
};

export const useGenerationJobDetail = (jobId: string | null): UseQueryResult<GenerationJob> => {
  return useQuery({
    queryKey: queryKeys.generationQueue.job(jobId || ''),
    queryFn: () => generationService.getJobDetail(jobId!),
    enabled: !!jobId,
    staleTime: 5 * 1000,
    refetchInterval: 5 * 1000,
  });
};

export const useQueueGeneration = (): UseMutationResult<GenerationJob, Error, TriggerGenerationPayload> => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: TriggerGenerationPayload) => generationService.triggerGeneration(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.generationQueue.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.jiraTickets.all });
    },
  });
};

export const useCancelGenerationJob = (): UseMutationResult<void, Error, string> => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (jobId: string) => generationService.cancelJob(jobId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.generationQueue.all });
    },
  });
};

export const useRetryGenerationJob = (): UseMutationResult<void, Error, string> => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (jobId: string) => generationService.retryJob(jobId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.generationQueue.all });
    },
  });
};

export const useQueueBatchGeneration = (): UseMutationResult<{ queued: number; jobIds: string[] }, Error, TriggerGenerationPayload> => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: TriggerGenerationPayload) => generationService.queueBatch(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.generationQueue.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.jiraTickets.all });
    },
  });
};