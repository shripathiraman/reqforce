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
  ProjectMember,
  JiraWorkspaceConfig,
  JiraPolling,
} from '@/types/jira.types';
import type { PaginatedResponse } from '@/types/api.types';

/** A sync downloads every ticket before it answers. */
const SYNC_TIMEOUT_MS = 5 * 60 * 1000;

export const jiraService = {
  getPolling: async (): Promise<JiraPolling> => {
    const response = await apiClient.get<JiraPolling>(endpoints.jira.polling);
    return response.data;
  },

  updatePolling: async (intervalMinutes: number): Promise<JiraPolling> => {
    const response = await apiClient.put<JiraPolling>(endpoints.jira.polling, { intervalMinutes });
    return response.data;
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

  resyncTickets: async (ticketIds: string[]): Promise<{ synced: number }> => {
    const response = await apiClient.post<{ synced: number }>(
      endpoints.jira.resync,
      { ticketIds }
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
    const response = await apiClient.post<{ synced: number; errors: { projectKey: string; error: string }[] }>(endpoints.jira.projectSync(key), {}, { timeout: SYNC_TIMEOUT_MS });
    return response.data;
  },

  updateTicketDescription: async (id: string, description: string): Promise<void> => {
    await apiClient.patch(endpoints.jira.ticketUpdate(id), { description });
  },

  reviewTicket: async (
    id: string,
    decision: 'approved' | 'rejected',
    comment?: string,
  ): Promise<JiraTicket> => {
    const response = await apiClient.post<JiraTicket>(endpoints.jira.ticketReview(id), { decision, comment });
    return response.data;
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

  getProjectMembers: async (key: string): Promise<ProjectMember[]> => {
    const response = await apiClient.get<ProjectMember[]>(endpoints.jira.projectMembers(key));
    return response.data;
  },

  addProjectMember: async (key: string, userId: string): Promise<void> => {
    await apiClient.post(endpoints.jira.projectMembers(key), { userId });
  },

  removeProjectMember: async (key: string, userId: string): Promise<void> => {
    await apiClient.delete(endpoints.jira.projectMember(key, userId));
  },

  getPromptPreview: async (
    key: string,
    fieldsToExtract: Array<{ id: string; role: string }>,
  ): Promise<{
    xml: string;
    systemPrompt: string;
    sampleTicketKey: string | null;
    fieldBreakdown: { primary: string[]; context: string[]; excluded: string[] };
    emptyFields: string[];
  }> => {
    const response = await apiClient.post<{
      xml: string;
      systemPrompt: string;
      sampleTicketKey: string | null;
      fieldBreakdown: { primary: string[]; context: string[]; excluded: string[] };
      emptyFields: string[];
    }>(endpoints.jira.projectPromptPreview(key), { fieldsToExtract });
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
