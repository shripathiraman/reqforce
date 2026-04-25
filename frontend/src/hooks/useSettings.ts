/**
 * Settings Query Hooks
 * TanStack Query hooks for settings and configuration
 */

import { useQuery } from '@tanstack/react-query';
import type { UseQueryResult } from '@tanstack/react-query';
import { apiClient } from '@/services/api.client';
import { endpoints } from '@/config/api.config';
import { queryKeys } from '@/config/query-keys.config';
import type { BudgetSettings, BudgetSettingsApi, BudgetUsage } from '@/types/budget';
import { toBudgetSettings } from '@/types/budget';

// ─── Workflow Tuning Type ────────────────────────────────────

export interface WorkflowTuning {
  temperature: number;
  maxTokens: number;
  timeoutMs: number;
  topP: number;
  frequencyPenalty: number;
  presencePenalty: number;
  responseMode: 'text' | 'json' | 'schema';
  streaming: boolean;
  retryCount: number;
  budgetCeilingUsd: number;
  loggingEnabled: boolean;
  primaryProvider: string | null;
  primaryModel: string | null;
  fallbackProvider: string | null;
  fallbackModel: string | null;
}

export type LlmConfig = {
  primary: {
    provider: string;
    apiKey: string;
    simpleModel: string;
    largeModel: string;
  };
  fallback: {
    provider: string;
    apiKey: string;
    simpleModel: string;
    largeModel: string;
  };
  // New workflow configs
  requirementParsing: WorkflowTuning;
  requirementScoring: WorkflowTuning;
  testCaseGeneration: WorkflowTuning;
  deepevalEvaluation: WorkflowTuning;
  smartHelper: WorkflowTuning;
  intentClassification: WorkflowTuning;
  // Legacy compat
  parsing: { temperature: number; maxTokens: number; timeoutMs: number };
  generation: { temperature: number; maxTokens: number; timeoutMs: number };
  chatbot: { temperature: number; maxTokens: number; timeoutMs: number };
  intent: { temperature: number; maxTokens: number; timeoutMs: number };
};

export interface ProviderStatus {
  provider: string;
  label: string;
  connected: boolean;
}

/**
 * Hook to fetch budget configuration
 */
export const useBudgetConfig = (
  enabled: boolean = true
): UseQueryResult<BudgetSettings> => {
  return useQuery({
    queryKey: queryKeys.settings.budgetConfig(),
    queryFn: async () => {
      const response = await apiClient.get<BudgetSettingsApi>(endpoints.settings.budget);
      return toBudgetSettings(response.data);
    },
    enabled,
    staleTime: 0,
    gcTime: 10 * 60 * 1000, // 10 minutes
  });
};

/**
 * Hook to fetch budget usage
 */
export const useBudgetUsage = (): UseQueryResult<BudgetUsage> => {
  return useQuery({
    queryKey: queryKeys.settings.budgetUsage(),
    queryFn: async () => {
      const response = await apiClient.get<BudgetUsage>(endpoints.settings.budgetUsage);
      return response.data;
    },
    staleTime: 1 * 60 * 1000, // 1 minute
    gcTime: 5 * 60 * 1000, // 5 minutes
    refetchInterval: 2 * 60 * 1000, // Auto-refetch every 2 minutes
  });
};

/**
 * Hook to fetch LLM configuration
 */
export const useLlmConfig = (): UseQueryResult<LlmConfig> => {
  return useQuery({
    queryKey: queryKeys.settings.llmConfig(),
    queryFn: async () => {
      const response = await apiClient.get<LlmConfig>(endpoints.settings.llmConfig);
      return response.data;
    },
    staleTime: 10 * 60 * 1000, // 10 minutes
    gcTime: 30 * 60 * 1000, // 30 minutes
  });
};

/**
 * Hook to fetch provider connection statuses
 */
export const useProviderStatuses = (): UseQueryResult<ProviderStatus[]> => {
  return useQuery({
    queryKey: queryKeys.settings.providerStatuses(),
    queryFn: async () => {
      const response = await apiClient.get<ProviderStatus[]>(endpoints.settings.llmProviderStatuses);
      return response.data;
    },
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
  });
};
