export interface BudgetAllocations {
  generation: number;
  chatbot: number;
  parsing: number;
}

export interface BudgetSettings {
  monthlyLimit: number;
  alertThreshold: number;
  allocations: BudgetAllocations;
}

export interface BudgetStats {
  spent: number;
  monthlyLimit: number;
  percentage: number;
  alertThreshold: number;
  currency: 'EUR';
}