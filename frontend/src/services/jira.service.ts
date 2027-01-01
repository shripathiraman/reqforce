/**
 * Jira Service
 * Handles Jira ticket and project operations
 */

import { apiClient } from './api.client';
import { endpoints } from '@/config/api.config';
import type {
  AvailableProject,
  CreateProjectPayload,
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
  UpdateProjectPayload,
} from '@/types/jira.types';
import type { PaginatedResponse } from '@/types/api.types';

export interface ResyncResult {
  synced: number;
  errors: { projectKey: string; error: string }[];
}

/** A sync downloads every ticket before it answers. */
const SYNC_TIMEOUT_MS = 5 * 60 * 1000;

export const jiraService = {
  getConnection: async (): Promise<JiraConnection> => {
    const response = await apiClient.get<JiraConnection>(endpoints.jira.connection);
    return response.data;
  },

  updatePolling: async (intervalMinutes: number): Promise<void> => {
    await apiClient.put(endpoints.jira.polling, { intervalMinutes });
  },

  /**
   * Get paginated list of Jira tickets with filters
   */
  getTickets: async (filters?: TicketFilters): Promise<PaginatedResponse<JiraTicket>> => {
    const response = await apiClient.get<PaginatedResponse<JiraTicket>>(endpoints.jira.tickets, {
      params: filters,
    });
    return response.data;
  },

  getTicketStats: async (): Promise<JiraTicketStats> => {
    const response = await apiClient.get<JiraTicketStats>(endpoints.jira.stats);
    return response.data;
  },

  /**
   * Get detailed information about a specific ticket
   */
  getTicketDetail: async (id: string): Promise<TicketDetail> => {
    const response = await apiClient.get<TicketDetail>(endpoints.jira.ticketDetail(id));
    return response.data;
  },

  /**
   * Get list of all projects
   */
  getProjects: async (): Promise<JiraProject[]> => {
    const response = await apiClient.get<JiraProject[]>(endpoints.jira.projects);
    return response.data;
  },

  getAvailableProjects: async (): Promise<AvailableProject[]> => {
    const response = await apiClient.get<AvailableProject[]>(endpoints.jira.availableProjects);
    return response.data;
  },

  getProjectChoices: async (key: string): Promise<ProjectChoices> => {
    const response = await apiClient.get<ProjectChoices>(endpoints.jira.projectChoices(key));
    return response.data;
  },

  getPeople: async (): Promise<ProjectPerson[]> => {
    const response = await apiClient.get<ProjectPerson[]>(endpoints.jira.people);
    return response.data;
  },

  addProject: async (payload: CreateProjectPayload): Promise<JiraProject> => {
    const response = await apiClient.post<JiraProject>(endpoints.jira.projects, payload);
    return response.data;
  },

  updateProject: async (key: string, payload: UpdateProjectPayload): Promise<JiraProject> => {
    const response = await apiClient.patch<JiraProject>(endpoints.jira.projectDetail(key), payload);
    return response.data;
  },

  removeProject: async (key: string): Promise<void> => {
    await apiClient.delete(endpoints.jira.projectDetail(key));
  },

  /**
   * Manually sync with Jira (fetch new tickets)
   */
  syncTickets: async (): Promise<{ synced: number; projects: string[]; errors: { projectKey: string; error: string }[] }> => {
    const response = await apiClient.post<{ synced: number; projects: string[]; errors: { projectKey: string; error: string }[] }>(
      endpoints.jira.sync,
      {},
      { timeout: SYNC_TIMEOUT_MS }
    );
    return response.data;
  },

  processTickets: async (ticketIds: string[]): Promise<{ processed: number; errors: { ticketId: string; error: string }[] }> => {
    const response = await apiClient.post<{ processed: number; errors: { ticketId: string; error: string }[] }>(
      endpoints.jira.process,
      { ticketIds }
    );
    return response.data;
  },

  resyncTickets: async (ticketIds: string[]): Promise<ResyncResult> => {
    const response = await apiClient.post<ResyncResult>(
      endpoints.jira.resync,
      { ticketIds },
      { timeout: SYNC_TIMEOUT_MS }
    );
    return response.data;
  },

  validateToken: async (): Promise<{ valid: boolean; message?: string }> => {
    const response = await apiClient.post<{ valid: boolean; message?: string }>(
      endpoints.jira.validateToken,
    );
    return response.data;
  },

  /**
   * Handle Jira webhook payload (internal, usually called by backend)
   */
  handleWebhook: async (payload: unknown): Promise<void> => {
    await apiClient.post(endpoints.jira.webhook, payload);
  },

  updateTicketDescription: async (id: string, description: string): Promise<void> => {
    await apiClient.patch(endpoints.jira.ticketUpdate(id), { description });
  },

  cancelTicket: async (id: string): Promise<JiraTicket> => {
    const response = await apiClient.post<JiraTicket>(endpoints.jira.ticketCancel(id), {});
    return response.data;
  },

  reprocessTicket: async (id: string): Promise<JiraTicket> => {
    const response = await apiClient.post<JiraTicket>(endpoints.jira.ticketReprocess(id), {});
    return response.data;
  },

  requeueTicket: async (id: string): Promise<JiraTicket> => {
    const response = await apiClient.post<JiraTicket>(endpoints.jira.ticketRequeue(id), {});
    return response.data;
  },

  /** With these field settings, which need not be saved */
  getPromptPreview: async (key: string, fieldsToExtract: FieldAssignment[]): Promise<PromptPreview> => {
    const response = await apiClient.post<PromptPreview>(endpoints.jira.projectPromptPreview(key), {
      fieldsToExtract,
    });
    return response.data;
  },

  getWorkspaceConfig: async (): Promise<JiraWorkspaceConfig> => {
    const response = await apiClient.get<JiraWorkspaceConfig>(endpoints.settings.jiraWorkspace);
    return response.data;
  },

  updateWorkspaceConfig: async (payload: Partial<JiraWorkspaceConfig>): Promise<JiraWorkspaceConfig> => {
    const response = await apiClient.patch<JiraWorkspaceConfig>(endpoints.settings.jiraWorkspace, payload);
    return response.data;
  },

  testWorkspaceConnection: async (payload: Partial<JiraWorkspaceConfig>): Promise<{ success: boolean; message: string }> => {
    const response = await apiClient.post<{ success: boolean; message: string }>(endpoints.settings.jiraWorkspaceTest, payload);
    return response.data;
  },
};
