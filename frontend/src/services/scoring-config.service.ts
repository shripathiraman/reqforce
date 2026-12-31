import { apiClient } from './api.client';
import { endpoints } from '@/config/api.config';
import type {
  ScoringTemplate,
  ProjectScoringConfig,
  ScoringConfigVersion,
  UpsertScoringConfigPayload,
  ConfigTestResult,
  ConfigTestPayload,
  TemplatePrompt,
} from '@/types/scoring-config.types';

export const templatesService = {
  getAll: async (): Promise<ScoringTemplate[]> => {
    const response = await apiClient.get<ScoringTemplate[]>(endpoints.templates.list);
    return response.data;
  },

  getPrompt: async (id: string): Promise<string> => {
    const response = await apiClient.get<TemplatePrompt>(endpoints.templates.prompt(id));
    return response.data.prompt;
  },

  savePrompt: async (id: string, prompt: string): Promise<TemplatePrompt> => {
    const response = await apiClient.put<TemplatePrompt>(endpoints.templates.prompt(id), { prompt });
    return response.data;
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
