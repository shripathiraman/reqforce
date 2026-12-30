import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { UseMutationResult, UseQueryResult } from '@tanstack/react-query';
import { queryKeys } from '@/config/query-keys.config';
import { evaluationService } from '@/services/evaluation.service';
import type {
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

export const useTriggerEvaluation = (): UseMutationResult<
  TriggerEvaluationResponse,
  Error,
  TriggerEvaluationPayload
> => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload) => evaluationService.trigger(payload),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.evaluation.all }),
  });
};
