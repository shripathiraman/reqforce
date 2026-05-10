import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/services/api.client';
import { endpoints } from '@/config/api.config';
import { queryKeys } from '@/config/query-keys.config';
import type { WorkflowState, StartWorkflowResponse } from '@/types/workflow.types';

export function useWorkflowList() {
  return useQuery({
    queryKey: queryKeys.workflow.list(),
    queryFn: async () => {
      const res = await apiClient.get<WorkflowState[]>(endpoints.workflow.list);
      return res.data;
    },
    staleTime: 30_000,
  });
}

export function useWorkflowState(workflowStateId: string | null, enabled = true) {
  return useQuery({
    queryKey: queryKeys.workflow.detail(workflowStateId ?? ''),
    queryFn: async () => {
      const res = await apiClient.get<WorkflowState>(
        endpoints.workflow.detail(workflowStateId!),
      );
      return res.data;
    },
    enabled: !!workflowStateId && enabled,
    // Poll every 3 s while workflow is still running
    refetchInterval: (query) => {
      const data = query.state.data;
      if (!data) return 3_000;
      if (data.status === 'running') return 3_000;
      if (data.status === 'waiting_hitl') return 15_000;
      return false;
    },
    staleTime: 0,
  });
}

export function useStartWorkflow() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (dto: { jiraTicketId: string; projectId: string }) => {
      const res = await apiClient.post<StartWorkflowResponse>(
        endpoints.workflow.start,
        dto,
      );
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.workflow.all });
    },
  });
}
