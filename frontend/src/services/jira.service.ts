/**
 * Jira Service
 * Handles Jira ticket and project operations
 */

import { apiClient } from './api.client';
import { endpoints } from '@/config/api.config';
import type {
  JiraTicket,
  JiraProject,
  TicketFilters,
  TicketDetail,
  AddProjectPayload,
  JiraWebhookRegistration,
  RegisterWebhookPayload,
  UpdateWebhookPayload,
  JiraTicketStats,
  JiraProjectConfig,
  SaveProjectConfigPayload,
  JiraProjectMeta,
  UpdateProjectPayload,
} from '@/types/jira.types';
import type { PaginatedResponse } from '@/types/api.types';

export const jiraService = {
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

  /**
   * Get project by ID
   */
  getProjectDetail: async (id: string): Promise<JiraProject> => {
    const response = await apiClient.get<JiraProject>(endpoints.jira.projectDetail(id));
    return response.data;
  },

  addProject: async (payload: AddProjectPayload): Promise<JiraProject> => {
    const response = await apiClient.post<JiraProject>(endpoints.jira.projects, payload);
    return response.data;
  },

  updateProject: async (id: string, payload: UpdateProjectPayload): Promise<JiraProject> => {
    const response = await apiClient.put<JiraProject>(endpoints.jira.projectDetail(id), payload);
    return response.data;
  },

  removeProject: async (id: string): Promise<void> => {
    await apiClient.delete(endpoints.jira.projectDetail(id));
  },

  /**
   * Manually sync with Jira (fetch new tickets)
   */
  syncTickets: async (): Promise<{ synced: number; projects: string[]; errors: { projectKey: string; error: string }[] }> => {
    const response = await apiClient.post<{ synced: number; projects: string[]; errors: { projectKey: string; error: string }[] }>(
      endpoints.jira.sync,
      { fullSync: true }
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

  // ─── Webhooks ────────────────────────────────────────────

  getWebhooks: async (): Promise<JiraWebhookRegistration[]> => {
    const response = await apiClient.get<JiraWebhookRegistration[]>(endpoints.jira.webhooks);
    return response.data;
  },

  registerWebhook: async (payload: RegisterWebhookPayload): Promise<JiraWebhookRegistration> => {
    const response = await apiClient.post<JiraWebhookRegistration>(endpoints.jira.webhooks, payload);
    return response.data;
  },

  updateWebhook: async (id: string, payload: UpdateWebhookPayload): Promise<JiraWebhookRegistration> => {
    const response = await apiClient.patch<JiraWebhookRegistration>(endpoints.jira.webhookDetail(id), payload);
    return response.data;
  },

  deleteWebhook: async (id: string): Promise<void> => {
    await apiClient.delete(endpoints.jira.webhookDetail(id));
  },

  getProjectMeta: async (key: string): Promise<JiraProjectMeta> => {
    const response = await apiClient.get<JiraProjectMeta>(endpoints.jira.projectMeta(key));
    return response.data;
  },

  getProjectConfig: async (key: string): Promise<JiraProjectConfig> => {
    const response = await apiClient.get<JiraProjectConfig>(endpoints.jira.projectConfig(key));
    return response.data;
  },

  saveProjectConfig: async (key: string, payload: SaveProjectConfigPayload): Promise<JiraProjectConfig> => {
    const response = await apiClient.put<JiraProjectConfig>(endpoints.jira.projectConfig(key), payload);
    return response.data;
  },

  syncProject: async (key: string): Promise<{ synced: number; errors: { projectKey: string; error: string }[] }> => {
    const response = await apiClient.post<{ synced: number; errors: { projectKey: string; error: string }[] }>(endpoints.jira.projectSync(key), {});
    return response.data;
  },

  updateTicketDescription: async (id: string, description: string): Promise<void> => {
    await apiClient.patch(endpoints.jira.ticketUpdate(id), { description });
  },
};
