export type RuleConditionField =
  | 'title'
  | 'description'
  | 'businessValue'
  | 'acceptanceCriteria'
  | 'constraints';

export type RuleConditionOperator =
  | 'equals'
  | 'contains'
  | 'greaterThan'
  | 'lessThan'
  | 'startsWith'
  | 'endsWith'
  | 'isEmpty'
  | 'isNotEmpty';

export interface RuleCondition {
  field: RuleConditionField;
  operator: RuleConditionOperator;
  value: string;
}

export interface ScoringRule {
  id: string;
  name: string;
  enabled: boolean;
  condition?: RuleCondition; // Legacy
  conditions?: RuleCondition[]; // New chained rules
  logicJoin?: 'AND' | 'OR';
  points: number;
}

export interface InstructionTag {
  id: string;
  name: string;
  description: string;
  promptAddition: string;
}

export type TemplateTier = 'standard' | 'premium';

export interface ScoringTemplate {
  id: string;
  name: string;
  description: string;
  isBuiltin: boolean;
  parentTemplateId: string | null;
  industry: string | null;
  tier: TemplateTier;
  rules: ScoringRule[];
  llmPromptBase: string;
  langfusePromptName: string | null;
  llmInstructionTags: InstructionTag[];
  strategyMapping: Record<string, string>;
  version: number;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectScoringConfig {
  id: string;
  projectId: string;
  templateId: string;
  ruleOverrides: ScoringRule[] | null;
  promptOverrideTags: string[] | null;
  customPrompt: string | null;
  thresholdBlocker: number;
  thresholdRefinement: number;
  ruleEngineWeight: number;
  llmAdjustmentWeight: number;
  strategyMapping: Record<string, string> | null;
  llmModel: string;
  llmMaxTokens: number;
  llmConfidenceThreshold: number;
  isActive: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface ScoringConfigVersion {
  id: string;
  configId: string;
  versionNumber: number;
  configSnapshot: Record<string, unknown>;
  changedBy: string;
  changeSummary: string;
  isCurrent: boolean;
  createdAt: string;
}

export interface UpsertScoringConfigPayload {
  templateId: string;
  ruleOverrides?: ScoringRule[] | null;
  promptOverrideTags?: string[] | null;
  customPrompt?: string | null;
  thresholdBlocker?: number;
  thresholdRefinement?: number;
  ruleEngineWeight?: number;
  llmAdjustmentWeight?: number;
  llmModel?: string;
  llmMaxTokens?: number;
  llmConfidenceThreshold?: number;
  changeSummary?: string;
}

export interface ConfigTestResult {
  ticketKey: string;
  summary: string;
  currentScore: number | null;
  proposedScore: number;
  delta: number | null;
  firedRules: string[];
}

export interface ConfigTestPayload {
  proposedRules: ScoringRule[];
  limit?: number;
}
