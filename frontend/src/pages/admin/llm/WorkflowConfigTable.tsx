import type { WorkflowTuning } from '@/hooks/useSettings';
import { WorkflowConfigRow } from './WorkflowConfigRow';

// ─── Provider / Model Data ───────────────────────────────────

export interface ProviderInfo {
  value: string;
  label: string;
}

export const PROVIDERS: ProviderInfo[] = [
  { value: 'groq', label: 'Groq' },
  { value: 'openai', label: 'OpenAI' },
  { value: 'gemini', label: 'Google Gemini' },
  { value: 'anthropic', label: 'Anthropic Claude' },
  { value: 'testleaf', label: 'TestLeaf' },
];

export const MODEL_MAP: Record<string, { simple: string[]; large: string[] }> = {
  groq: {
    simple: ['llama-3.1-8b-instant', 'llama-3.2-3b-preview', 'gemma2-9b-it', 'mixtral-8x7b-32768'],
    large: ['qwen/qwen3-32b', 'llama-3.3-70b-versatile'],
  },
  openai: {
    simple: ['gpt-5.4-mini', 'gpt-5.4-mini-2026-03-17'],
    large: ['gpt-5.4'],
  },
  testleaf: {
    simple: ['testleaf-fast', 'testleaf-lite'],
    large: ['testleaf-pro', 'testleaf-ultra'],
  },
  gemini: {
    simple: ['gemini-1.5-flash', 'gemini-2.0-flash-lite', 'gemini-2.0-flash'],
    large: ['gemini-1.5-pro', 'gemini-2.5-pro'],
  },
  anthropic: {
    simple: ['claude-haiku-3-5', 'claude-haiku-3'],
    large: ['claude-sonnet-4', 'claude-sonnet-3-7', 'claude-opus-4'],
  },
};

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
    label: 'DeepEval Evaluation',
    description: 'Evaluate generated test cases for accuracy and completeness via the DeepEval sidecar service.',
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
    primaryProvider: null, primaryModel: null, fallbackProvider: null, fallbackModel: null,
  },
  requirementScoring: {
    temperature: 0.1, maxTokens: 1200, timeoutMs: 20000, topP: 1.0, frequencyPenalty: 0, presencePenalty: 0,
    responseMode: 'schema', streaming: false, retryCount: 2, budgetCeilingUsd: 0.05, loggingEnabled: true,
    primaryProvider: null, primaryModel: null, fallbackProvider: null, fallbackModel: null,
  },
  testCaseGeneration: {
    temperature: 0.3, maxTokens: 4096, timeoutMs: 60000, topP: 1.0, frequencyPenalty: 0, presencePenalty: 0,
    responseMode: 'json', streaming: false, retryCount: 2, budgetCeilingUsd: 0.10, loggingEnabled: true,
    primaryProvider: null, primaryModel: null, fallbackProvider: null, fallbackModel: null,
  },
  deepevalEvaluation: {
    temperature: 0.0, maxTokens: 1024, timeoutMs: 30000, topP: 1.0, frequencyPenalty: 0, presencePenalty: 0,
    responseMode: 'schema', streaming: false, retryCount: 1, budgetCeilingUsd: 0.05, loggingEnabled: true,
    primaryProvider: null, primaryModel: null, fallbackProvider: null, fallbackModel: null,
  },
  smartHelper: {
    temperature: 0.5, maxTokens: 2048, timeoutMs: 30000, topP: 1.0, frequencyPenalty: 0, presencePenalty: 0,
    responseMode: 'text', streaming: true, retryCount: 2, budgetCeilingUsd: 0.08, loggingEnabled: true,
    primaryProvider: null, primaryModel: null, fallbackProvider: null, fallbackModel: null,
  },
  intentClassification: {
    temperature: 0.2, maxTokens: 256, timeoutMs: 10000, topP: 1.0, frequencyPenalty: 0, presencePenalty: 0,
    responseMode: 'json', streaming: false, retryCount: 1, budgetCeilingUsd: 0.01, loggingEnabled: true,
    primaryProvider: null, primaryModel: null, fallbackProvider: null, fallbackModel: null,
  },
};

// ─── WorkflowConfigTable Component ──────────────────────────

interface WorkflowConfigTableProps {
  workflows: Record<WorkflowKey, WorkflowTuning>;
  globalPrimary: { provider: string; simpleModel: string; largeModel: string };
  globalFallback: { provider: string; simpleModel: string; largeModel: string };
  onWorkflowChange: (key: WorkflowKey, tuning: WorkflowTuning) => void;
}

export function WorkflowConfigTable({ workflows, globalPrimary, globalFallback, onWorkflowChange }: WorkflowConfigTableProps) {
  return (
    <div className="space-y-3">
      {/* Column headers (desktop) */}
      <div className="hidden lg:grid lg:grid-cols-[minmax(220px,1.3fr)_120px_1fr_auto] gap-4 px-4 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        <span>Workflow</span>
        <span className="text-center">Status</span>
        <span>Routing</span>
        <span>Actions</span>
      </div>

      {WORKFLOW_KEYS.map((key) => (
        <WorkflowConfigRow
          key={key}
          workflowKey={key}
          tuning={workflows[key] || WORKFLOW_DEFAULTS[key]}
          globalPrimary={globalPrimary}
          globalFallback={globalFallback}
          onTuningChange={(t) => onWorkflowChange(key, t)}
        />
      ))}
    </div>
  );
}
