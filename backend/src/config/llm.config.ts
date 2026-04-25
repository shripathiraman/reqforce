import { registerAs } from '@nestjs/config';

/**
 * Helper: read a workflow tuning block from env vars.
 * Supports both legacy keys (e.g. LLM_PARSING_TEMPERATURE) and new
 * workflow keys (e.g. LLM_REQUIREMENT_PARSING_TEMPERATURE).
 * New keys take precedence.
 */
function workflowTuning(
  newPrefix: string,
  legacyPrefix: string | null,
  defaults: {
    temperature: number;
    maxTokens: number;
    timeoutMs: number;
    topP: number;
    frequencyPenalty: number;
    presencePenalty: number;
    responseMode: string;
    streaming: boolean;
    retryCount: number;
    budgetCeilingUsd: number;
    loggingEnabled: boolean;
  },
) {
  const env = (key: string, fallback: string) => {
    // Try new prefix first, then legacy, then fallback
    const newVal = process.env[`LLM_${newPrefix}_${key}`];
    if (newVal !== undefined) return newVal;
    if (legacyPrefix) {
      const legacyVal = process.env[`LLM_${legacyPrefix}_${key}`];
      if (legacyVal !== undefined) return legacyVal;
    }
    return fallback;
  };

  return {
    temperature: parseFloat(env('TEMPERATURE', String(defaults.temperature))),
    maxTokens: parseInt(env('MAX_TOKENS', String(defaults.maxTokens)), 10),
    timeoutMs: parseInt(env('TIMEOUT_MS', String(defaults.timeoutMs)), 10),
    topP: parseFloat(env('TOP_P', String(defaults.topP))),
    frequencyPenalty: parseFloat(env('FREQUENCY_PENALTY', String(defaults.frequencyPenalty))),
    presencePenalty: parseFloat(env('PRESENCE_PENALTY', String(defaults.presencePenalty))),
    responseMode: env('RESPONSE_MODE', defaults.responseMode),
    streaming: env('STREAMING', String(defaults.streaming)) === 'true',
    retryCount: parseInt(env('RETRY_COUNT', String(defaults.retryCount)), 10),
    budgetCeilingUsd: parseFloat(env('BUDGET_CEILING_USD', String(defaults.budgetCeilingUsd))),
    loggingEnabled: env('LOGGING_ENABLED', String(defaults.loggingEnabled)) === 'true',
    // Per-workflow provider/model overrides (null = use global primary/fallback)
    primaryProvider: process.env[`LLM_${newPrefix}_PRIMARY_PROVIDER`] || null,
    primaryModel: process.env[`LLM_${newPrefix}_PRIMARY_MODEL`] || null,
    fallbackProvider: process.env[`LLM_${newPrefix}_FALLBACK_PROVIDER`] || null,
    fallbackModel: process.env[`LLM_${newPrefix}_FALLBACK_MODEL`] || null,
  };
}

export const llmConfig = registerAs('llm', () => ({
  primary: {
    provider: process.env.PRIMARY_PROVIDER || 'groq',
    apiKey: process.env.PRIMARY_API_KEY || '',
    simpleModel: process.env.PRIMARY_MODEL_SIMPLE || 'llama-3.1-8b-instant',
    largeModel: process.env.PRIMARY_MODEL_LARGE || 'llama-3.3-70b-versatile',
  },
  fallback: {
    provider: process.env.FALLBACK_PROVIDER || 'openai',
    apiKey: process.env.FALLBACK_API_KEY || '',
    simpleModel: process.env.FALLBACK_MODEL_SIMPLE || 'gpt-4o-mini',
    largeModel: process.env.FALLBACK_MODEL_LARGE || 'gpt-4o',
  },

  // ── Workflow-specific tuning (6 workflows) ─────────────────

  requirementParsing: workflowTuning('REQUIREMENT_PARSING', 'PARSING', {
    temperature: 0.1,
    maxTokens: 1024,
    timeoutMs: 15000,
    topP: 1.0,
    frequencyPenalty: 0,
    presencePenalty: 0,
    responseMode: 'schema',
    streaming: false,
    retryCount: 2,
    budgetCeilingUsd: 0.05,
    loggingEnabled: true,
  }),

  requirementScoring: workflowTuning('REQUIREMENT_SCORING', null, {
    temperature: 0.1,
    maxTokens: 1200,
    timeoutMs: 20000,
    topP: 1.0,
    frequencyPenalty: 0,
    presencePenalty: 0,
    responseMode: 'schema',
    streaming: false,
    retryCount: 2,
    budgetCeilingUsd: 0.05,
    loggingEnabled: true,
  }),

  testCaseGeneration: workflowTuning('TEST_CASE_GENERATION', 'GENERATION', {
    temperature: 0.3,
    maxTokens: 4096,
    timeoutMs: 60000,
    topP: 1.0,
    frequencyPenalty: 0,
    presencePenalty: 0,
    responseMode: 'json',
    streaming: false,
    retryCount: 2,
    budgetCeilingUsd: 0.10,
    loggingEnabled: true,
  }),

  deepevalEvaluation: workflowTuning('DEEPEVAL_EVALUATION', null, {
    temperature: 0.0,
    maxTokens: 1024,
    timeoutMs: 30000,
    topP: 1.0,
    frequencyPenalty: 0,
    presencePenalty: 0,
    responseMode: 'schema',
    streaming: false,
    retryCount: 1,
    budgetCeilingUsd: 0.05,
    loggingEnabled: true,
  }),

  smartHelper: workflowTuning('SMART_HELPER', 'CHATBOT', {
    temperature: 0.5,
    maxTokens: 2048,
    timeoutMs: 30000,
    topP: 1.0,
    frequencyPenalty: 0,
    presencePenalty: 0,
    responseMode: 'text',
    streaming: true,
    retryCount: 2,
    budgetCeilingUsd: 0.08,
    loggingEnabled: true,
  }),

  intentClassification: workflowTuning('INTENT_CLASSIFICATION', 'INTENT', {
    temperature: 0.2,
    maxTokens: 256,
    timeoutMs: 10000,
    topP: 1.0,
    frequencyPenalty: 0,
    presencePenalty: 0,
    responseMode: 'json',
    streaming: false,
    retryCount: 1,
    budgetCeilingUsd: 0.01,
    loggingEnabled: true,
  }),

  // Legacy aliases — kept for backward compat in configService.get('llm.parsing.*')
  parsing: {
    temperature: parseFloat(process.env.LLM_REQUIREMENT_PARSING_TEMPERATURE || process.env.LLM_PARSING_TEMPERATURE || '0.1'),
    maxTokens: parseInt(process.env.LLM_REQUIREMENT_PARSING_MAX_TOKENS || process.env.LLM_PARSING_MAX_TOKENS || '1024', 10),
    timeoutMs: parseInt(process.env.LLM_REQUIREMENT_PARSING_TIMEOUT_MS || process.env.LLM_PARSING_TIMEOUT_MS || '15000', 10),
  },
  generation: {
    temperature: parseFloat(process.env.LLM_TEST_CASE_GENERATION_TEMPERATURE || process.env.LLM_GENERATION_TEMPERATURE || '0.3'),
    maxTokens: parseInt(process.env.LLM_TEST_CASE_GENERATION_MAX_TOKENS || process.env.LLM_GENERATION_MAX_TOKENS || '4096', 10),
    timeoutMs: parseInt(process.env.LLM_TEST_CASE_GENERATION_TIMEOUT_MS || process.env.LLM_GENERATION_TIMEOUT_MS || '60000', 10),
  },
  chatbot: {
    temperature: parseFloat(process.env.LLM_SMART_HELPER_TEMPERATURE || process.env.LLM_CHATBOT_TEMPERATURE || '0.5'),
    maxTokens: parseInt(process.env.LLM_SMART_HELPER_MAX_TOKENS || process.env.LLM_CHATBOT_MAX_TOKENS || '2048', 10),
    timeoutMs: parseInt(process.env.LLM_SMART_HELPER_TIMEOUT_MS || process.env.LLM_CHATBOT_TIMEOUT_MS || '30000', 10),
  },
  intent: {
    temperature: parseFloat(process.env.LLM_INTENT_CLASSIFICATION_TEMPERATURE || process.env.LLM_INTENT_TEMPERATURE || '0.2'),
    maxTokens: parseInt(process.env.LLM_INTENT_CLASSIFICATION_MAX_TOKENS || process.env.LLM_INTENT_MAX_TOKENS || '256', 10),
    timeoutMs: parseInt(process.env.LLM_INTENT_CLASSIFICATION_TIMEOUT_MS || process.env.LLM_INTENT_TIMEOUT_MS || '10000', 10),
  },

  // Retry config
  retryCount: parseInt(process.env.LLM_RETRY_COUNT || '2', 10),
  retryBackoffBaseMs: parseInt(process.env.LLM_RETRY_BACKOFF_BASE_MS || '1000', 10),
}));

export interface WorkflowTuning {
  temperature: number;
  maxTokens: number;
  timeoutMs: number;
  topP: number;
  frequencyPenalty: number;
  presencePenalty: number;
  responseMode: string;
  streaming: boolean;
  retryCount: number;
  budgetCeilingUsd: number;
  loggingEnabled: boolean;
  primaryProvider: string | null;
  primaryModel: string | null;
  fallbackProvider: string | null;
  fallbackModel: string | null;
}

export interface LlmConfig {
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
  requirementParsing: WorkflowTuning;
  requirementScoring: WorkflowTuning;
  testCaseGeneration: WorkflowTuning;
  deepevalEvaluation: WorkflowTuning;
  smartHelper: WorkflowTuning;
  intentClassification: WorkflowTuning;
  // Legacy aliases
  parsing: { temperature: number; maxTokens: number; timeoutMs: number };
  generation: { temperature: number; maxTokens: number; timeoutMs: number };
  chatbot: { temperature: number; maxTokens: number; timeoutMs: number };
  intent: { temperature: number; maxTokens: number; timeoutMs: number };
  retryCount: number;
  retryBackoffBaseMs: number;
}
