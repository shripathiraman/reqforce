/**
 * Jira Mutation Hooks
 * TanStack Query mutations for Jira operations
 */

import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { UseMutationResult } from '@tanstack/react-query';
import { jiraService } from '@/services';
import { queryKeys } from '@/config/query-keys.config';
import type {
  JiraWebhookRegistration,
  RegisterWebhookPayload,
  UpdateWebhookPayload,
} from '@/types/jira.types';

/**
 * Hook for syncing Jira tickets
 */
export const useSyncJiraTickets = (): UseMutationResult<{ synced: number; added: number; updated: number }, Error> => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => jiraService.syncTickets(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.jiraTickets.all });
    },
  });
};

/**
 * Hook for registering a Jira webhook
 */
export const useRegisterWebhook = (): UseMutationResult<JiraWebhookRegistration, Error, RegisterWebhookPayload> => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: RegisterWebhookPayload) => jiraService.registerWebhook(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.jiraTickets.webhooks() });
    },
  });
};

/**
 * Hook for updating a Jira webhook
 */
export const useUpdateWebhook = (): UseMutationResult<JiraWebhookRegistration, Error, { id: string; payload: UpdateWebhookPayload }> => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, payload }) => jiraService.updateWebhook(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.jiraTickets.webhooks() });
    },
  });
};

/**
 * Hook for deleting a Jira webhook
 */
export const useDeleteWebhook = (): UseMutationResult<void, Error, string> => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => jiraService.deleteWebhook(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.jiraTickets.webhooks() });
    },
  });
};
