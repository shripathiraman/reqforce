import { apiClient } from './api.client';
import { endpoints } from '@/config/api.config';
import type {
  ScoringTemplate,
  ProjectScoringConfig,
  ScoringConfigVersion,
  UpsertScoringConfigPayload,
  ConfigTestResult,
  ConfigTestPayload,
} from '@/types/scoring-config.types';

export const templatesService = {
  getAll: async (): Promise<ScoringTemplate[]> => {
    const response = await apiClient.get<ScoringTemplate[]>(endpoints.templates.list);
    return response.data;
  },

  getBuiltin: async (): Promise<ScoringTemplate[]> => {
    const response = await apiClient.get<ScoringTemplate[]>(endpoints.templates.builtin);
    return response.data;
  },

  getPremium: async (): Promise<ScoringTemplate[]> => {
    const response = await apiClient.get<ScoringTemplate[]>(endpoints.templates.premium);
    return response.data;
  },

  getByIndustry: async (industry: string): Promise<ScoringTemplate[]> => {
    const response = await apiClient.get<ScoringTemplate[]>(endpoints.templates.byIndustry(industry));
    return response.data;
  },

  getFiltered: async (params: { industry?: string; tier?: string }): Promise<ScoringTemplate[]> => {
    const response = await apiClient.get<ScoringTemplate[]>(endpoints.templates.list, { params });
    return response.data;
  },

  getOne: async (id: string): Promise<ScoringTemplate> => {
    const response = await apiClient.get<ScoringTemplate>(endpoints.templates.detail(id));
    return response.data;
  },

  create: async (payload: Partial<ScoringTemplate>): Promise<ScoringTemplate> => {
    const response = await apiClient.post<ScoringTemplate>(endpoints.templates.create, payload);
    return response.data;
  },

  update: async (id: string, payload: Partial<ScoringTemplate>): Promise<ScoringTemplate> => {
    const response = await apiClient.put<ScoringTemplate>(endpoints.templates.update(id), payload);
    return response.data;
  },

  delete: async (id: string): Promise<void> => {
    await apiClient.delete(endpoints.templates.delete(id));
  },

  getPrompt: async (id: string): Promise<{ prompt: string; version?: number; isDynamic: boolean }> => {
    const response = await apiClient.get(endpoints.templates.getPrompt(id));
    return response.data;
  },

  syncPrompt: async (id: string, prompt: string): Promise<void> => {
    await apiClient.post(endpoints.templates.syncPrompt(id), { prompt });
  },
};

export const scoringConfigService = {
  get: async (projectId: string): Promise<ProjectScoringConfig> => {
    const response = await apiClient.get<ProjectScoringConfig>(
      endpoints.scoringConfig.detail(projectId),
    );
    return response.data;
  },

  create: async (
    projectId: string,
    payload: UpsertScoringConfigPayload,
  ): Promise<ProjectScoringConfig> => {
    const response = await apiClient.post<ProjectScoringConfig>(
      endpoints.scoringConfig.create(projectId),
      payload,
    );
    return response.data;
  },

  update: async (
    projectId: string,
    payload: UpsertScoringConfigPayload,
  ): Promise<ProjectScoringConfig> => {
    const response = await apiClient.put<ProjectScoringConfig>(
      endpoints.scoringConfig.update(projectId),
      payload,
    );
    return response.data;
  },

  getHistory: async (projectId: string): Promise<ScoringConfigVersion[]> => {
    const response = await apiClient.get<ScoringConfigVersion[]>(
      endpoints.scoringConfig.history(projectId),
    );
    return response.data;
  },

  getVersion: async (
    projectId: string,
    versionId: string,
  ): Promise<ScoringConfigVersion> => {
    const response = await apiClient.get<ScoringConfigVersion>(
      endpoints.scoringConfig.version(projectId, versionId),
    );
    return response.data;
  },

  rollback: async (
    projectId: string,
    versionId: string,
  ): Promise<ProjectScoringConfig> => {
    const response = await apiClient.post<ProjectScoringConfig>(
      endpoints.scoringConfig.rollback(projectId),
      { versionId },
    );
    return response.data;
  },

  test: async (
    projectId: string,
    payload: ConfigTestPayload,
  ): Promise<ConfigTestResult[]> => {
    const response = await apiClient.post<ConfigTestResult[]>(
      endpoints.scoringConfig.test(projectId),
      payload,
    );
    return response.data;
  },
};
