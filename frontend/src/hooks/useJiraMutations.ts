/**
 * Jira Mutation Hooks
 * TanStack Query mutations for Jira operations
 */

import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { UseMutationResult } from '@tanstack/react-query';
import { toast } from 'sonner'; // used in onError handlers
import { jiraService } from '@/services';
import { queryKeys } from '@/config/query-keys.config';
import { getErrorMessage } from '@/utils/http';
import type {
  CreateProjectPayload,
  JiraProject,
  JiraWorkspaceConfig,
  UpdateProjectPayload,
} from '@/types/jira.types';
import type { ResyncResult } from '@/services/jira.service';

/**
 * Hook for syncing Jira tickets
 */
export const useSyncJiraTickets = (): UseMutationResult<{ synced: number; projects: string[]; errors: { projectKey: string; error: string }[] }, Error, void> => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => jiraService.syncTickets(),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.jiraTickets.all });
      if (data.errors.length > 0) {
        toast.error(`Sync failed for: ${data.errors.map(e => `${e.projectKey} (${e.error})`).join(', ')}`);
      }
      if (data.synced > 0) {
        toast.success(`Sync complete — ${data.synced} ticket(s) synced`);
      } else if (data.errors.length === 0) {
        toast.info('Sync complete — no new or updated tickets found');
      }
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'Jira sync failed. Check your settings and try again.'));
    },
  });
};

/**
 * Hook for processing specific Jira tickets through the LangGraph workflow
 */
export const useProcessJiraTickets = (): UseMutationResult<{ processed: number; errors: { ticketId: string; error: string }[] }, Error, string[]> => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (ticketIds: string[]) => jiraService.processTickets(ticketIds),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.jiraTickets.all });
      if (data.errors.length > 0) {
        toast.error(`Not started: ${data.errors.map((e) => e.error).join(', ')}`);
      }
      // The worker needs a moment to take the job. From then on, the list refreshes itself.
      setTimeout(() => queryClient.invalidateQueries({ queryKey: queryKeys.jiraTickets.all }), 2000);
      if (data.processed > 0) {
        toast.success(`Started processing ${data.processed} ticket(s)`);
      }
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'Failed to process tickets.'));
    },
  });
};

/**
 * Hook for resyncing specific Jira tickets
 */
export const useResyncSelectedTickets = (): UseMutationResult<ResyncResult, Error, string[]> => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (ticketIds: string[]) => jiraService.resyncTickets(ticketIds),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.jiraTickets.all });
      data.errors.forEach((e) => toast.error(`Re-sync problem in ${e.projectKey}: ${e.error}`));
      if (data.synced > 0) {
        toast.success(`Updated ${data.synced} ticket(s) from Jira`);
      } else if (data.errors.length === 0) {
        toast.info('Nothing changed in Jira for these tickets');
      }
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'Failed to re-sync tickets.'));
    },
  });
};

/** Any change to a project can show or hide tickets. */
function useProjectMutation<Result, Input>(
  mutationFn: (input: Input) => Promise<Result>,
): UseMutationResult<Result, Error, Input> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.jiraTickets.all }),
        // Quality Rules lists the projects too, and User Management who sees them
        queryClient.invalidateQueries({ queryKey: queryKeys.qualityRules.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.users.all }),
      ]),
  });
}

export const useAddProject = (): UseMutationResult<JiraProject, Error, CreateProjectPayload> =>
  useProjectMutation((payload) => jiraService.addProject(payload));

export const useUpdateProject = (): UseMutationResult<
  JiraProject,
  Error,
  { key: string; payload: UpdateProjectPayload }
> => useProjectMutation(({ key, payload }) => jiraService.updateProject(key, payload));

export const useRemoveProject = (): UseMutationResult<void, Error, string> =>
  useProjectMutation((key) => jiraService.removeProject(key));

export interface ConnectionChange {
  account: Partial<JiraWorkspaceConfig>;
  /** Left out when it did not change */
  intervalMinutes?: number;
}

export const useSaveConnection = (): UseMutationResult<void, Error, ConnectionChange> => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ account, intervalMinutes }) => {
      await jiraService.updateWorkspaceConfig(account);
      if (intervalMinutes !== undefined) await jiraService.updatePolling(intervalMinutes);
    },
    // Also after an error, because the first of the two may be saved
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.settings.jiraConfig() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.jiraTickets.all }),
      ]),
  });
};

export const useTestConnection = (): UseMutationResult<
  { success: boolean; message: string },
  Error,
  Partial<JiraWorkspaceConfig>
> => useMutation({ mutationFn: (account) => jiraService.testWorkspaceConnection(account) });
