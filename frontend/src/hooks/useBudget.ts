import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { UseMutationResult, UseQueryResult } from '@tanstack/react-query';
import { apiClient } from '@/services/api.client';
import { endpoints } from '@/config/api.config';
import { queryKeys } from '@/config/query-keys.config';
import type { KpiSummary } from '@/types/dashboard.types';
import type {
  BudgetSettings,
  BudgetSettingsApi,
  BudgetUsage,
} from '@/types/budget';
import { toBudgetSettings, toBudgetSettingsApi } from '@/types/budget';

export const useBudgetSettings = (enabled: boolean = true): UseQueryResult<BudgetSettings> => {
  return useQuery({
    queryKey: queryKeys.settings.budgetConfig(),
    queryFn: async () => {
      const response = await apiClient.get<BudgetSettingsApi>(endpoints.settings.budget);
      return toBudgetSettings(response.data);
    },
    enabled,
    staleTime: 0,
    gcTime: 10 * 60 * 1000,
  });
};

export const useBudgetUsage = (): UseQueryResult<BudgetUsage> => {
  return useQuery({
    queryKey: queryKeys.settings.budgetUsage(),
    queryFn: async () => {
      const response = await apiClient.get<BudgetUsage>(endpoints.settings.budgetUsage);
      return response.data;
    },
    staleTime: 60 * 1000,
    gcTime: 5 * 60 * 1000,
    refetchInterval: 2 * 60 * 1000,
  });
};

type BudgetMutationContext = {
  previousBudgetSettings?: BudgetSettings;
  previousBudgetSettingsApi?: BudgetSettingsApi;
  previousDashboardSummary?: KpiSummary;
  previousDashboardStats?: unknown;
};

export const useSaveBudget = (): UseMutationResult<BudgetSettings, Error, BudgetSettings, BudgetMutationContext> => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (settings: BudgetSettings) => {
      const payload = toBudgetSettingsApi(settings);
      const response = await apiClient.patch<BudgetSettingsApi>(endpoints.settings.budget, payload);
      return toBudgetSettings(response.data);
    },
    onMutate: async (nextSettings) => {
      await Promise.all([
        queryClient.cancelQueries({ queryKey: queryKeys.settings.budgetConfig() }),
        queryClient.cancelQueries({ queryKey: queryKeys.dashboard.summary }),
        queryClient.cancelQueries({ queryKey: queryKeys.dashboard.stats() }),
      ]);

      const previousBudgetSettings = queryClient.getQueryData<BudgetSettings>(queryKeys.settings.budgetConfig());
      const previousBudgetSettingsApi = queryClient.getQueryData<BudgetSettingsApi>(queryKeys.settings.budgetConfig());
      const previousDashboardSummary = queryClient.getQueryData<KpiSummary>(queryKeys.dashboard.summary);
      const previousDashboardStats = queryClient.getQueryData(queryKeys.dashboard.stats());

      const nextLimit = Number(nextSettings.monthlyLimit ?? 0);

      queryClient.setQueryData(queryKeys.settings.budgetConfig(), nextSettings);

      queryClient.setQueryData<KpiSummary | undefined>(queryKeys.dashboard.summary, (current) => {
        if (!current) {
          return current;
        }

        const spent = Number(current.budget?.spent ?? current.budgetUsage?.spent ?? 0);
        const percentage = nextLimit > 0 ? (spent / nextLimit) * 100 : 0;

        return {
          ...current,
          budget: {
            spent,
            monthlyLimit: nextLimit,
            percentage,
            alertThreshold: Number(nextSettings.alertThreshold ?? 80),
            currency: current.budget?.currency ?? current.budgetUsage?.currency ?? 'EUR',
          },
          budgetUsage: {
            spent,
            limit: nextLimit,
            percentUsed: percentage,
            currency: current.budgetUsage?.currency ?? current.budget?.currency ?? 'EUR',
          },
        };
      });

      queryClient.setQueryData(queryKeys.dashboard.stats(), (current: any) => {
        if (!current) {
          return current;
        }

        const spent = Number(current?.budget?.monthlyUsed ?? current?.budget?.spent ?? 0);
        const usagePercentage = nextLimit > 0 ? (spent / nextLimit) * 100 : 0;

        return {
          ...current,
          budget: {
            ...(current.budget ?? {}),
            monthlyBudget: nextLimit,
            monthlyLimit: nextLimit,
            monthlyUsed: spent,
            spent,
            usagePercentage,
            percentage: usagePercentage,
            alertThreshold: Number(nextSettings.alertThreshold ?? 80),
          },
        };
      });

      return {
        previousBudgetSettings,
        previousBudgetSettingsApi,
        previousDashboardSummary,
        previousDashboardStats,
      };
    },
    onError: (_error, _newSettings, context) => {
      if (context?.previousBudgetSettings !== undefined) {
        queryClient.setQueryData(queryKeys.settings.budgetConfig(), context.previousBudgetSettings);
      } else if (context?.previousBudgetSettingsApi !== undefined) {
        queryClient.setQueryData(queryKeys.settings.budgetConfig(), context.previousBudgetSettingsApi);
      }

      if (context?.previousDashboardSummary !== undefined) {
        queryClient.setQueryData(queryKeys.dashboard.summary, context.previousDashboardSummary);
      }

      if (context?.previousDashboardStats !== undefined) {
        queryClient.setQueryData(queryKeys.dashboard.stats(), context.previousDashboardStats);
      }
    },
    onSuccess: (updatedSettings) => {
      queryClient.setQueryData(queryKeys.settings.budgetConfig(), updatedSettings);

      queryClient.invalidateQueries({ queryKey: queryKeys.budget.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.settings.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.stats() });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.summary });
      queryClient.invalidateQueries({ queryKey: queryKeys.tokenUsage.all });
      queryClient.invalidateQueries({ queryKey: ['token-usage'] });
    },
  });
};