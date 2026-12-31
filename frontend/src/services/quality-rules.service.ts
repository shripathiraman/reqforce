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

  /** The instructions that a rule set adds to the AI prompt for scoring */
  async getInstructions(id: string): Promise<string> {
    return (await apiClient.get<{ prompt: string }>(paths.instructions(id))).data.prompt;
  },

  /** `synced` is false if Langfuse still has the older text, which then wins. */
  async saveInstructions(id: string, prompt: string): Promise<{ synced: boolean }> {
    return (await apiClient.put<{ synced: boolean }>(paths.instructions(id), { prompt })).data;
  },

  async preview(payload: PreviewPayload): Promise<RulesPreview> {
    return (await apiClient.post<RulesPreview>(paths.preview, payload)).data;
  },
};
