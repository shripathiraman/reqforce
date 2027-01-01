/**
 * Jira Query Hooks
 * TanStack Query hooks for Jira integration
 */

import { useQuery } from '@tanstack/react-query';
import type { UseQueryResult } from '@tanstack/react-query';
import { jiraService } from '@/services';
import { queryKeys } from '@/config/query-keys.config';
import type {
  AvailableProject,
  JiraConnection,
  JiraProject,
  JiraTicket,
  JiraTicketStats,
  JiraWorkspaceConfig,
  ProjectChoices,
  ProjectPerson,
  PromptPreview,
  FieldAssignment,
  TicketDetail,
  TicketFilters,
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

export const useJiraConnection = (): UseQueryResult<JiraConnection> => {
  return useQuery({
    queryKey: queryKeys.jiraTickets.connection(),
    queryFn: () => jiraService.getConnection(),
    refetchInterval: 60 * 1000,
  });
};

/** The projects in Jira that are not added yet. */
export const useAvailableProjects = (enabled: boolean): UseQueryResult<AvailableProject[]> => {
  return useQuery({
    queryKey: queryKeys.jiraTickets.availableProjects(),
    queryFn: () => jiraService.getAvailableProjects(),
    enabled,
    retry: false,
  });
};

/** The ticket types, statuses and fields that Jira has for a project. */
export const useProjectChoices = (projectKey: string): UseQueryResult<ProjectChoices> => {
  return useQuery({
    queryKey: queryKeys.jiraTickets.projectChoices(projectKey),
    queryFn: () => jiraService.getProjectChoices(projectKey),
    enabled: !!projectKey,
    staleTime: 10 * 60 * 1000,
    retry: false,
  });
};

export const useProjectPeople = (): UseQueryResult<ProjectPerson[]> => {
  return useQuery({
    queryKey: queryKeys.jiraTickets.people(),
    queryFn: () => jiraService.getPeople(),
  });
};

export const useJiraPromptPreview = (
  projectKey: string,
  fields: FieldAssignment[],
): UseQueryResult<PromptPreview> => {
  return useQuery({
    queryKey: queryKeys.jiraTickets.projectPromptPreview(projectKey, fields),
    queryFn: () => jiraService.getPromptPreview(projectKey, fields),
    staleTime: 0,
    retry: false,
  });
};

/** The account of ReqForce in Jira. Admins only. */
export const useJiraWorkspaceConfig = (): UseQueryResult<JiraWorkspaceConfig> => {
  return useQuery({
    queryKey: queryKeys.settings.jiraConfig(),
    queryFn: () => jiraService.getWorkspaceConfig(),
    staleTime: 5 * 60 * 1000,
    gcTime: 15 * 60 * 1000,
  });
};
