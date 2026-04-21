import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { UseMutationResult, UseQueryResult } from '@tanstack/react-query';
import { queryKeys } from '@/config/query-keys.config';
import { evaluationService } from '@/services/evaluation.service';
import type {
  EvaluationRun,
  LatestEvaluationResult,
  TriggerEvaluationPayload,
  TriggerEvaluationResponse,
} from '@/types/evaluation.types';

export const useLatestEvaluationResult = (
  testCaseId: string,
  enabled: boolean = true,
): UseQueryResult<LatestEvaluationResult | null> => {
  return useQuery({
    queryKey: queryKeys.evaluation.latest(testCaseId),
    queryFn: () => evaluationService.getLatestResult(testCaseId),
    enabled: enabled && !!testCaseId,
    staleTime: 30 * 1000,
    gcTime: 10 * 60 * 1000,
  });
};

export const useEvaluationRun = (
  runId: string | null,
  enabled: boolean = true,
): UseQueryResult<EvaluationRun> => {
  return useQuery({
    queryKey: queryKeys.evaluation.run(runId ?? 'pending'),
    queryFn: () => evaluationService.getRun(runId ?? ''),
    enabled: enabled && !!runId,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return status === 'queued' || status === 'processing' ? 2000 : false;
    },
    staleTime: 10 * 1000,
    gcTime: 10 * 60 * 1000,
  });
};

export const useTriggerEvaluation = (): UseMutationResult<
  TriggerEvaluationResponse,
  Error,
  TriggerEvaluationPayload
> => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload) => evaluationService.trigger(payload),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.evaluation.all });
      variables.testCaseIds.forEach((testCaseId) => {
        queryClient.invalidateQueries({ queryKey: queryKeys.evaluation.latest(testCaseId) });
      });
    },
  });
};
