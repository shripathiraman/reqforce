import { registerAs } from '@nestjs/config';

export const budgetConfig = registerAs('budget', () => {
  return {
    monthlyBudgetEuro: 25,
    allocation: {
      generation: 40,
      chatbot: 40,
      parsing: 20,
    },
    perUserDailyLimit: {
      qa_tester: 1.0,
      qa_lead: 2.0,
      admin: 5.0,
    },
    alertThresholds: [50, 80, 95],
    exhaustionBehavior: 'fallback_to_groq' as 'fallback_to_groq' | 'hard_stop',
  };
});

export interface BudgetConfig {
  monthlyBudgetEuro: number;
  allocation: {
    generation: number;
    chatbot: number;
    parsing: number;
  };
  perUserDailyLimit: {
    qa_tester: number;
    qa_lead: number;
    admin: number;
  };
  alertThresholds: number[];
  exhaustionBehavior: 'fallback_to_groq' | 'hard_stop';
}
