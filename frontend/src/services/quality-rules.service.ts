import { endpoints } from '@/config/api.config';
import type {
  Check,
  PreviewPayload,
  QualityRules,
  RuleSetPayload,
  RulesPreview,
  ScoreLimits,
} from '@/types/quality-rules.types';
import { apiClient } from './api.client';

const paths = endpoints.qualityRules;

export const qualityRulesService = {
  async get(): Promise<QualityRules> {
    return (await apiClient.get<QualityRules>(paths.all)).data;
  },

  async saveStandard(payload: { checks: Check[]; version: number }): Promise<void> {
    await apiClient.put(paths.standard, payload);
  },

  async create(payload: RuleSetPayload & { copyOf?: string }): Promise<void> {
    await apiClient.post(paths.ruleSets, payload);
  },

  async save(id: string, payload: RuleSetPayload & { version: number }): Promise<void> {
    await apiClient.put(paths.ruleSet(id), payload);
  },

  async remove(id: string): Promise<void> {
    await apiClient.delete(paths.ruleSet(id));
  },

  async assign(projectId: string, ruleSetId: string | null): Promise<void> {
    await apiClient.put(paths.project(projectId), { ruleSetId });
  },

  async saveLimits(limits: ScoreLimits): Promise<void> {
    await apiClient.put(paths.limits, limits);
  },

  async preview(payload: PreviewPayload): Promise<RulesPreview> {
    return (await apiClient.post<RulesPreview>(paths.preview, payload)).data;
  },
};
