/**
 * Jira Query Hooks
 * TanStack Query hooks for Jira integration
 */

import { useQuery } from '@tanstack/react-query';
import type { UseQueryResult } from '@tanstack/react-query';
import { jiraService } from '@/services';
import { queryKeys } from '@/config/query-keys.config';
import type {
  JiraTicket,
  JiraProject,
  TicketFilters,
  TicketDetail,
  JiraWebhookRegistration,
  JiraTicketStats,
  JiraProjectConfig,
  JiraProjectMeta,
  ProjectMember,
  JiraWorkspaceConfig,
  JiraPolling,
} from '@/types/jira.types';
import type { PaginatedResponse } from '@/types/api.types';
import { getPaginatedItems } from '@/utils/http';

const WORKING_STATUSES: JiraTicket['status'][] = [
  'parsing',
  'scoring',
  'generation_queued',
  'generating',
];
const REFRESH_MS = 3000;

/** Ask again while the worker is busy with one of the tickets on screen. */
function refreshWhileWorking(tickets: JiraTicket[]): number | false {
  return tickets.some((ticket) => WORKING_STATUSES.includes(ticket.status)) ? REFRESH_MS : false;
}

/**
 * Hook to fetch all Jira tickets
 */
export const useJiraTickets = (
  filters?: TicketFilters,
  enabled: boolean = true
): UseQueryResult<PaginatedResponse<JiraTicket>> => {
  const resolvedPage = filters?.page ?? 1;
  const resolvedPageSize = Math.min(100, Math.max(1, filters?.pageSize ?? 10));
  const normalizedFilters = filters
    ? {
      ...filters,
      page: resolvedPage,
      pageSize: resolvedPageSize,
    }
    : undefined;

  return useQuery({
    queryKey: queryKeys.jiraTickets.list(normalizedFilters),
    queryFn: () => jiraService.getTickets(normalizedFilters),
    enabled,
    refetchInterval: ({ state }) => refreshWhileWorking(getPaginatedItems(state.data)),
    staleTime: 2 * 60 * 1000, // 2 minutes
    gcTime: 10 * 60 * 1000, // 10 minutes
  });
};

/**
 * Hook to fetch specific Jira ticket
 */
export const useJiraTicket = (
  ticketId: string,
  enabled: boolean = true
): UseQueryResult<TicketDetail> => {
  return useQuery({
    queryKey: queryKeys.jiraTickets.detail(ticketId),
    queryFn: () => jiraService.getTicketDetail(ticketId),
    enabled: enabled && !!ticketId,
    refetchInterval: ({ state }) => refreshWhileWorking(state.data ? [state.data] : []),
    staleTime: 3 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
  });
};

export const useJiraTicketStats = (): UseQueryResult<JiraTicketStats> => {
  return useQuery({
    queryKey: queryKeys.jiraTickets.stats(),
    queryFn: () => jiraService.getTicketStats(),
    staleTime: 30 * 1000,
    gcTime: 5 * 60 * 1000,
  });
};

/**
 * Hook to fetch Jira projects
 */
export const useJiraProjects = (): UseQueryResult<JiraProject[]> => {
  return useQuery({
    queryKey: queryKeys.jiraTickets.projects(),
    queryFn: () => jiraService.getProjects(),
    staleTime: 15 * 60 * 1000, // 15 minutes
    gcTime: 30 * 60 * 1000, // 30 minutes
  });
};

/**
 * Hook to fetch specific Jira project
 */
export const useJiraProject = (projectId: string): UseQueryResult<JiraProject> => {
  return useQuery({
    queryKey: queryKeys.jiraTickets.projectDetail(projectId),
    queryFn: () => jiraService.getProjectDetail(projectId),
    staleTime: 15 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
  });
};

/**
 * Hook to fetch Jira webhook registrations
 */
export const useJiraWebhooks = (): UseQueryResult<JiraWebhookRegistration[]> => {
  return useQuery({
    queryKey: queryKeys.jiraTickets.webhooks(),
    queryFn: () => jiraService.getWebhooks(),
    staleTime: 5 * 60 * 1000,
    gcTime: 15 * 60 * 1000,
  });
};

export const useJiraPolling = (): UseQueryResult<JiraPolling> => {
  return useQuery({
    queryKey: queryKeys.jiraTickets.polling(),
    queryFn: () => jiraService.getPolling(),
    refetchInterval: 60 * 1000,
  });
};

export const useJiraProjectConfig = (projectKey: string): UseQueryResult<JiraProjectConfig> => {
  return useQuery({
    queryKey: queryKeys.jiraTickets.projectConfig(projectKey),
    queryFn: () => jiraService.getProjectConfig(projectKey),
    enabled: !!projectKey,
    staleTime: 5 * 60 * 1000,
    gcTime: 15 * 60 * 1000,
  });
};

export const useJiraProjectMeta = (projectKey: string, enabled = false): UseQueryResult<JiraProjectMeta> => {
  return useQuery({
    queryKey: queryKeys.jiraTickets.projectMeta(projectKey),
    queryFn: () => jiraService.getProjectMeta(projectKey),
    enabled: enabled && !!projectKey,
    staleTime: 10 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    retry: 1,
  });
};

export const useProjectMembers = (projectKey: string, enabled = true): UseQueryResult<ProjectMember[]> => {
  return useQuery({
    queryKey: queryKeys.jiraTickets.projectMembers(projectKey),
    queryFn: () => jiraService.getProjectMembers(projectKey),
    enabled: enabled && !!projectKey,
    staleTime: 30 * 1000,
    gcTime: 15 * 60 * 1000,
  });
};

export const useJiraPromptPreview = (
  projectKey: string,
  fieldsToExtract: Array<{ id: string; role: string }>,
  enabled = false,
): UseQueryResult<{
  xml: string;
  systemPrompt: string;
  sampleTicketKey: string | null;
  fieldBreakdown: { primary: string[]; context: string[]; excluded: string[] };
  emptyFields: string[];
}> => {
  return useQuery({
    // Include serialized assignments in key so the query refreshes when the user changes them
    queryKey: [...queryKeys.jiraTickets.projectPromptPreview(projectKey), JSON.stringify(fieldsToExtract)],
    queryFn: () => jiraService.getPromptPreview(projectKey, fieldsToExtract),
    enabled: enabled && !!projectKey,
    staleTime: 0, // always reflect current assignments
    gcTime: 5 * 60 * 1000,
    retry: 1,
  });
};

export const useJiraWorkspaceConfig = (): UseQueryResult<JiraWorkspaceConfig> => {
  return useQuery({
    queryKey: queryKeys.settings.jiraConfig(),
    queryFn: () => jiraService.getWorkspaceConfig(),
    staleTime: 5 * 60 * 1000,
    gcTime: 15 * 60 * 1000,
  });
};
