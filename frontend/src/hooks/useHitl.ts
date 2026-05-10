import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/services/api.client';
import { endpoints } from '@/config/api.config';
import { queryKeys } from '@/config/query-keys.config';
import type { HitlReview, HitlStats, HitlStatus, SubmitHitlDecisionDto } from '@/types/hitl.types';

export function useMyHitlTasks() {
  return useQuery({
    queryKey: queryKeys.hitl.myTasks(),
    queryFn: async () => {
      const res = await apiClient.get<HitlReview[]>(endpoints.hitl.myTasks);
      return res.data;
    },
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
}

export function useAllHitlTasks(status?: HitlStatus) {
  return useQuery({
    queryKey: queryKeys.hitl.allTasks(status),
    queryFn: async () => {
      const params = status ? `?status=${status}` : '';
      const res = await apiClient.get<HitlReview[]>(`${endpoints.hitl.allTasks}${params}`);
      return res.data;
    },
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
}

export function useHitlStats() {
  return useQuery({
    queryKey: queryKeys.hitl.stats(),
    queryFn: async () => {
      const res = await apiClient.get<HitlStats>(endpoints.hitl.stats);
      return res.data;
    },
    staleTime: 60_000,
  });
}

export function useSubmitHitlDecision() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      hitlReviewId,
      dto,
    }: {
      hitlReviewId: string;
      dto: SubmitHitlDecisionDto;
    }) => {
      const res = await apiClient.post(endpoints.workflow.decide(hitlReviewId), dto);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.hitl.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.workflow.all });
    },
  });
}
