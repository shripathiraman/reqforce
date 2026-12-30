export interface BudgetAllocations {
  generation: number;
  chatbot: number;
  parsing: number;
}

export type ExhaustionBehavior = 'fallback_to_groq' | 'hard_stop';

export interface BudgetSettings {
  monthlyLimit: number;
  alertThreshold: number;
  allocations: BudgetAllocations;
  exhaustionBehavior: ExhaustionBehavior;
}

export interface BudgetStats {
  spent: number;
  monthlyLimit: number;
  percentage: number;
  alertThreshold: number;
  currency: string;
}

export interface BudgetSettingsApi {
  monthlyBudgetEur: number;
  alertThresholdPercent: number;
  allocation: BudgetAllocations;
  exhaustionBehavior: ExhaustionBehavior;
}

export interface BudgetUsage {
  totalCost: number;
  limit: number;
  percentage: number;
  currency: string;
  period: string;
  breakdown?: Record<string, { cost: number; percent: number }>;
}

export const toBudgetSettings = (api: BudgetSettingsApi): BudgetSettings => ({
  monthlyLimit: Number(api.monthlyBudgetEur ?? 0),
  alertThreshold: Number(api.alertThresholdPercent ?? 80),
  allocations: {
    generation: Number(api.allocation?.generation ?? 40),
    chatbot: Number(api.allocation?.chatbot ?? 40),
    parsing: Number(api.allocation?.parsing ?? 20),
  },
  exhaustionBehavior: api.exhaustionBehavior ?? 'fallback_to_groq',
});

export const toBudgetSettingsApi = (settings: BudgetSettings): BudgetSettingsApi => ({
  monthlyBudgetEur: Number(settings.monthlyLimit ?? 0),
  alertThresholdPercent: Number(settings.alertThreshold ?? 80),
  allocation: {
    generation: Number(settings.allocations?.generation ?? 40),
    chatbot: Number(settings.allocations?.chatbot ?? 40),
    parsing: Number(settings.allocations?.parsing ?? 20),
  },
  exhaustionBehavior: settings.exhaustionBehavior,
});
