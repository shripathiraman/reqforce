import { registerAs } from '@nestjs/config';

export const llmConfig = registerAs('llm', () => ({
  primary: {
    provider: 'groq',
    apiKey: '',
    simpleModel: 'llama-3.1-8b-instant',
    largeModel: 'llama-3.3-70b-versatile',
  },
  fallback: {
    provider: 'openai',
    apiKey: '',
    simpleModel: 'gpt-4o-mini',
    largeModel: 'gpt-4o',
  },

  requirementParsing: {
    temperature: 0.1, maxTokens: 1024, timeoutMs: 15000, topP: 1.0,
    frequencyPenalty: 0, presencePenalty: 0, responseMode: 'schema',
    streaming: false, retryCount: 2, budgetCeilingUsd: 0.05, loggingEnabled: true,
    primaryProvider: null, primaryModel: null, fallbackProvider: null, fallbackModel: null,
  },

  requirementScoring: {
    temperature: 0.1, maxTokens: 1200, timeoutMs: 20000, topP: 1.0,
    frequencyPenalty: 0, presencePenalty: 0, responseMode: 'schema',
    streaming: false, retryCount: 2, budgetCeilingUsd: 0.05, loggingEnabled: true,
    primaryProvider: null, primaryModel: null, fallbackProvider: null, fallbackModel: null,
  },

  testCaseGeneration: {
    temperature: 0.3, maxTokens: 4096, timeoutMs: 60000, topP: 1.0,
    frequencyPenalty: 0, presencePenalty: 0, responseMode: 'json',
    streaming: false, retryCount: 2, budgetCeilingUsd: 0.10, loggingEnabled: true,
    primaryProvider: null, primaryModel: null, fallbackProvider: null, fallbackModel: null,
  },

  deepevalEvaluation: {
    temperature: 0.0, maxTokens: 1024, timeoutMs: 30000, topP: 1.0,
    frequencyPenalty: 0, presencePenalty: 0, responseMode: 'schema',
    streaming: false, retryCount: 1, budgetCeilingUsd: 0.05, loggingEnabled: true,
    primaryProvider: null, primaryModel: null, fallbackProvider: null, fallbackModel: null,
  },

  smartHelper: {
    temperature: 0.5, maxTokens: 2048, timeoutMs: 30000, topP: 1.0,
    frequencyPenalty: 0, presencePenalty: 0, responseMode: 'text',
    streaming: true, retryCount: 2, budgetCeilingUsd: 0.08, loggingEnabled: true,
    primaryProvider: null, primaryModel: null, fallbackProvider: null, fallbackModel: null,
  },

  intentClassification: {
    temperature: 0.2, maxTokens: 256, timeoutMs: 10000, topP: 1.0,
    frequencyPenalty: 0, presencePenalty: 0, responseMode: 'json',
    streaming: false, retryCount: 1, budgetCeilingUsd: 0.01, loggingEnabled: true,
    primaryProvider: null, primaryModel: null, fallbackProvider: null, fallbackModel: null,
  },

  retryCount: 2,
  retryBackoffBaseMs: 1000,
  maxConcurrency: 5,
  cacheEnabled: false,
  cacheTtlMs: 86400000,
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
  primary: { provider: string; apiKey: string; simpleModel: string; largeModel: string };
  fallback: { provider: string; apiKey: string; simpleModel: string; largeModel: string };
  requirementParsing: WorkflowTuning;
  requirementScoring: WorkflowTuning;
  testCaseGeneration: WorkflowTuning;
  deepevalEvaluation: WorkflowTuning;
  smartHelper: WorkflowTuning;
  intentClassification: WorkflowTuning;
  retryCount: number;
  retryBackoffBaseMs: number;
  maxConcurrency: number;
  cacheEnabled: boolean;
  cacheTtlMs: number;
}
