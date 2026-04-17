import { registerAs } from '@nestjs/config';

export const budgetConfig = registerAs('budget', () => {
  const thresholds = (process.env.BUDGET_ALERT_THRESHOLDS || '50,80,95')
    .split(',')
    .map((t) => parseInt(t.trim(), 10));

  return {
    monthlyBudgetEuro: parseFloat(process.env.MONTHLY_BUDGET_EURO || '25'),
    allocation: {
      generation: parseInt(process.env.BUDGET_ALLOCATION_GENERATION || '40', 10),
      chatbot: parseInt(process.env.BUDGET_ALLOCATION_CHATBOT || '40', 10),
      parsing: parseInt(process.env.BUDGET_ALLOCATION_PARSING || '20', 10),
    },
    perUserDailyLimit: {
      qa_tester: parseFloat(process.env.BUDGET_DAILY_LIMIT_QA_TESTER || '1.0'),
      qa_lead: parseFloat(process.env.BUDGET_DAILY_LIMIT_QA_LEAD || '2.0'),
      admin: parseFloat(process.env.BUDGET_DAILY_LIMIT_ADMIN || '5.0'),
    },
    alertThresholds: thresholds,
    exhaustionBehavior: (process.env.BUDGET_EXHAUSTION_BEHAVIOR || 'fallback_to_groq') as
      | 'fallback_to_groq'
      | 'hard_stop',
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
