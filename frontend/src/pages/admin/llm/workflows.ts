import type { WorkflowTuning } from '@/hooks/useSettings';

// ─── Provider / Model Data ───────────────────────────────────

export interface ProviderInfo {
  value: string;
  label: string;
}

// Keep in step with backend-py/src/platform/llm/catalog.py
export const PROVIDERS: ProviderInfo[] = [
  { value: 'groq', label: 'Groq' },
  { value: 'openai', label: 'OpenAI' },
  { value: 'gemini', label: 'Google Gemini' },
];

export const MODEL_MAP: Record<string, { simple: string[]; large: string[] }> = {
  groq: {
    simple: ['openai/gpt-oss-20b'],
    large: ['openai/gpt-oss-120b'],
  },
  openai: {
    simple: ['gpt-6-luna', 'gpt-5.4-mini'],
    large: ['gpt-6.2-sol', 'gpt-5.4'],
  },
  gemini: {
    simple: ['gemini-3.5-flash-lite'],
    large: ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.1-pro-preview'],
  },
};

export function getModels(provider: string): string[] {
  const models = MODEL_MAP[provider];
  return models ? [...models.simple, ...models.large] : [];
}

/** The model of a workflow that has none of its own. */
export function defaultModel(
  workflow: WorkflowKey,
  slot: { simpleModel: string; largeModel: string },
): string {
  const simple: WorkflowKey[] = ['requirementParsing', 'requirementScoring', 'intentClassification'];
  return simple.includes(workflow) ? slot.simpleModel : slot.largeModel;
}

// ─── Workflow Metadata ──────────────────────────────────────

export type WorkflowKey =
  | 'requirementParsing'
  | 'requirementScoring'
  | 'testCaseGeneration'
  | 'deepevalEvaluation'
  | 'smartHelper'
  | 'intentClassification';

export const WORKFLOW_KEYS: WorkflowKey[] = [
  'requirementParsing',
  'requirementScoring',
  'testCaseGeneration',
  'deepevalEvaluation',
  'smartHelper',
  'intentClassification',
];

export const WORKFLOW_META: Record<WorkflowKey, { label: string; description: string; icon: string }> = {
  requirementParsing: {
    label: 'Requirement Parsing',
    description: 'Extract structured requirement fields from Jira tickets via LLM with Zod schema validation.',
    icon: '📋',
  },
  requirementScoring: {
    label: 'Requirement Scoring',
    description: 'Evaluate user story quality against a 9-point rubric to determine test-readiness.',
    icon: '📊',
  },
  testCaseGeneration: {
    label: 'Test Case Generation',
    description: 'Generate comprehensive test cases (positive, negative, boundary, edge) from parsed requirements.',
    icon: '⚙️',
  },
  deepevalEvaluation: {
    label: 'Test Case Evaluation',
    description: 'Compare the words of each test case with its requirement. It asks no AI model, so there is nothing to tune.',
    icon: '🔬',
  },
  smartHelper: {
    label: 'Smart Helper',
    description: 'Conversational AI assistant for QA teams — answers questions, triggers actions, interacts with Jira.',
    icon: '💬',
  },
  intentClassification: {
    label: 'Intent Classification',
    description: 'Categorize chatbot messages (Query, Action, Jira, General) for routing. Optimized for cheap, fast models.',
    icon: '🎯',
  },
};

// ─── Default Workflow Tuning ────────────────────────────────

export const WORKFLOW_DEFAULTS: Record<WorkflowKey, WorkflowTuning> = {
  requirementParsing: {
    temperature: 0.1, maxTokens: 1024, timeoutMs: 15000, topP: 1.0, frequencyPenalty: 0, presencePenalty: 0,
    responseMode: 'schema', streaming: false, retryCount: 2, budgetCeilingUsd: 0.05, loggingEnabled: true,
    primaryModel: null, fallbackModel: null,
  },
  requirementScoring: {
    temperature: 0.1, maxTokens: 1200, timeoutMs: 20000, topP: 1.0, frequencyPenalty: 0, presencePenalty: 0,
    responseMode: 'schema', streaming: false, retryCount: 2, budgetCeilingUsd: 0.05, loggingEnabled: true,
    primaryModel: null, fallbackModel: null, confidenceLimit: 70,
  },
  testCaseGeneration: {
    temperature: 0.3, maxTokens: 4096, timeoutMs: 60000, topP: 1.0, frequencyPenalty: 0, presencePenalty: 0,
    responseMode: 'json', streaming: false, retryCount: 2, budgetCeilingUsd: 0.10, loggingEnabled: true,
    primaryModel: null, fallbackModel: null,
  },
  deepevalEvaluation: {
    temperature: 0.0, maxTokens: 1024, timeoutMs: 30000, topP: 1.0, frequencyPenalty: 0, presencePenalty: 0,
    responseMode: 'schema', streaming: false, retryCount: 1, budgetCeilingUsd: 0.05, loggingEnabled: true,
    primaryModel: null, fallbackModel: null,
  },
  smartHelper: {
    temperature: 0.5, maxTokens: 2048, timeoutMs: 30000, topP: 1.0, frequencyPenalty: 0, presencePenalty: 0,
    responseMode: 'text', streaming: true, retryCount: 2, budgetCeilingUsd: 0.08, loggingEnabled: true,
    primaryModel: null, fallbackModel: null,
  },
  intentClassification: {
    temperature: 0.2, maxTokens: 256, timeoutMs: 10000, topP: 1.0, frequencyPenalty: 0, presencePenalty: 0,
    responseMode: 'json', streaming: false, retryCount: 1, budgetCeilingUsd: 0.01, loggingEnabled: true,
    primaryModel: null, fallbackModel: null,
  },
};
