/**
 * Settings Mutation Hooks
 * TanStack Query mutations for settings and configuration updates
 */

import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { UseMutationResult } from '@tanstack/react-query';
import { apiClient } from '@/services/api.client';
import { endpoints } from '@/config/api.config';
import type { KpiSummary } from '@/types/dashboard.types';
import { queryKeys } from '@/config/query-keys.config';
import type { BudgetSettings, BudgetSettingsApi } from '@/types/budget';
import { toBudgetSettings, toBudgetSettingsApi } from '@/types/budget';

interface JiraCredentialsPayload {
  userId: string;
  jiraEmail: string;
  jiraApiToken: string;
}

/**
 * Hook for updating budget configuration
 */
export const useUpdateBudgetConfig = (): UseMutationResult<BudgetSettings, Error, Partial<BudgetSettings>> => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (config: Partial<BudgetSettings>) => {
      const payload = toBudgetSettingsApi({
        monthlyLimit: Number(config.monthlyLimit ?? 0),
        alertThreshold: Number(config.alertThreshold ?? 80),
        allocations: {
          generation: Number(config.allocations?.generation ?? 40),
          chatbot: Number(config.allocations?.chatbot ?? 40),
          parsing: Number(config.allocations?.parsing ?? 20),
        },
      });
      const response = await apiClient.patch<BudgetSettingsApi>(endpoints.settings.budget, payload);
      return toBudgetSettings(response.data);
    },
    onSuccess: (updatedConfig) => {
      queryClient.setQueryData(queryKeys.settings.budgetConfig(), updatedConfig);
      queryClient.invalidateQueries({ queryKey: queryKeys.settings.budgetUsage() });
      queryClient.setQueryData<KpiSummary | undefined>(queryKeys.dashboard.summary, (current) => {
        if (!current) {
          return current;
        }

        const spent = Number(current.budget?.spent ?? current.budgetUsage?.spent ?? 0);
        const limit = Number(updatedConfig.monthlyLimit ?? 0);
        const percentage = limit > 0 ? (spent / limit) * 100 : 0;

        return {
          ...current,
          budget: {
            spent,
            monthlyLimit: limit,
            percentage,
            alertThreshold: Number(updatedConfig.alertThreshold ?? 80),
            currency: current.budget?.currency ?? current.budgetUsage?.currency ?? 'EUR',
          },
          budgetUsage: {
            spent,
            limit,
            percentUsed: percentage,
            currency: current.budgetUsage?.currency ?? current.budget?.currency ?? 'EUR',
          },
        };
      });

      queryClient.invalidateQueries({ queryKey: queryKeys.budget.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.stats() });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.summary });
      queryClient.invalidateQueries({ queryKey: queryKeys.tokenUsage.all });
      queryClient.invalidateQueries({ queryKey: ['token-usage'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.settings.all });
    },
  });
};

/**
 * Hook for updating LLM configuration
 */
export const useUpdateLlmConfig = (): UseMutationResult<unknown, Error, unknown> => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (config: unknown) => {
      const response = await apiClient.patch(endpoints.settings.llmConfig, config);
      return response.data;
    },
    onSuccess: (updatedConfig) => {
      queryClient.setQueryData(queryKeys.settings.llmConfig(), updatedConfig);
    },
  });
};

/**
 * Hook for testing LLM provider connection (legacy — with raw API key)
 */
export const useTestLlmConnection = (): UseMutationResult<
  { success: boolean; message: string },
  Error,
  { provider: string; apiKey: string }
> => {
  return useMutation({
    mutationFn: async (payload: { provider: string; apiKey: string }) => {
      const response = await apiClient.post<{ success: boolean; message: string }>(
        endpoints.settings.llmTestConnection,
        payload,
      );
      return response.data;
    },
  });
};

/**
 * Hook for testing workflow connectivity (new — uses stored credentials)
 */
interface WorkflowTestResult {
  success: boolean;
  message: string;
  provider: string;
  model: string;
}

export interface WorkflowConnectivityResult {
  primary: WorkflowTestResult;
  fallback: WorkflowTestResult;
}

export const useTestWorkflowConnectivity = (): UseMutationResult<
  WorkflowConnectivityResult,
  Error,
  { workflow: string }
> => {
  return useMutation({
    mutationFn: async (payload: { workflow: string }) => {
      const response = await apiClient.post<WorkflowConnectivityResult>(
        endpoints.settings.llmTestWorkflow,
        payload,
      );
      return response.data;
    },
  });
};

/**
 * Hook for resetting LLM configuration to defaults
 */
export const useResetLlmConfig = (): UseMutationResult<unknown, Error, void> => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      const response = await apiClient.post(endpoints.settings.llmReset);
      return response.data;
    },
    onSuccess: (updatedConfig) => {
      queryClient.setQueryData(queryKeys.settings.llmConfig(), updatedConfig);
      queryClient.invalidateQueries({ queryKey: queryKeys.settings.providerStatuses() });
    },
  });
};

/**
 * Hook for updating Jira configuration
 */
export const useUpdateJiraConfig = (): UseMutationResult<{ message: string }, Error, JiraCredentialsPayload> => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ userId, jiraEmail, jiraApiToken }: JiraCredentialsPayload) => {
      const response = await apiClient.patch<{ message: string }>(endpoints.users.jiraToken(userId), {
        jiraEmail,
        jiraApiToken,
      });
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.jiraTickets.projects() });
    },
  });
};
