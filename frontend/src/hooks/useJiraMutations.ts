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
  JiraProject,
  JiraWebhookRegistration,
  RegisterWebhookPayload,
  UpdateWebhookPayload,
  JiraProjectConfig,
  SaveProjectConfigPayload,
  UpdateProjectPayload,
  JiraWorkspaceConfig,
  JiraPolling,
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

export const useSaveProjectConfig = (): UseMutationResult<
  JiraProjectConfig,
  Error,
  { key: string; payload: SaveProjectConfigPayload }
> => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ key, payload }) => jiraService.saveProjectConfig(key, payload),
    onSuccess: (_, { key }) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.jiraTickets.projectConfig(key) });
    },
  });
};

export const useSyncProject = (): UseMutationResult<{ synced: number; errors: { projectKey: string; error: string }[] }, Error, string> => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (key: string) => jiraService.syncProject(key),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.jiraTickets.all });
      if (data.errors.length > 0) {
        toast.error(`Sync failed: ${data.errors[0].error}`);
      } else {
        toast.success(`Project sync complete — ${data.synced} ticket(s) synced`);
      }
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'Project sync failed'));
    },
  });
};

export const useUpdateJiraPolling = (): UseMutationResult<JiraPolling, Error, number> => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (intervalMinutes: number) => jiraService.updatePolling(intervalMinutes),
    onSuccess: (polling) => {
      queryClient.setQueryData(queryKeys.jiraTickets.polling(), polling);
      toast.success('Polling frequency saved');
    },
    onError: (error) => toast.error(getErrorMessage(error, 'Failed to save the polling frequency')),
  });
};

export const useRemoveProject = (): UseMutationResult<void, Error, string> => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => jiraService.removeProject(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.jiraTickets.all });
    },
  });
};

export const useUpdateProject = (): UseMutationResult<
  JiraProject,
  Error,
  { id: string; payload: UpdateProjectPayload }
> => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, payload }) => jiraService.updateProject(id, payload),
    onSuccess: (updatedProject) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.jiraTickets.projects() });
      queryClient.invalidateQueries({ queryKey: queryKeys.jiraTickets.projectDetail(updatedProject.id) });
      toast.success('Project details updated successfully');
    },
    onError: (error) => {
      toast.error(error.message || 'Failed to update project');
    },
  });
};

export const useAddProjectMember = (projectKey: string): UseMutationResult<void, Error, string> => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => jiraService.addProjectMember(projectKey, userId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.jiraTickets.projectMembers(projectKey) });
    },
    onError: (error) => toast.error(error.message || 'Failed to add member'),
  });
};

export const useRemoveProjectMember = (projectKey: string): UseMutationResult<void, Error, string> => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => jiraService.removeProjectMember(projectKey, userId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.jiraTickets.projectMembers(projectKey) });
    },
    onError: (error) => toast.error(error.message || 'Failed to remove member'),
  });
};

export const useUpdateJiraWorkspaceConfig = (): UseMutationResult<
  JiraWorkspaceConfig,
  Error,
  Partial<JiraWorkspaceConfig>
> => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload) => jiraService.updateWorkspaceConfig(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.settings.jiraConfig() });
      toast.success('Jira workspace settings saved');
    },
    onError: (error) => toast.error(error.message || 'Failed to save Jira settings'),
  });
};
