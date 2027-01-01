import type { JiraTicketStatus } from './jira.types';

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

/** One sentence that is true or false for a ticket */
export interface Check {
  id: string;
  name: string;
  enabled: boolean;
  /** A ticket that misses it always goes to a person */
  mustHave: boolean;
  conditions: RuleCondition[];
  logicJoin: 'AND' | 'OR' | null;
}

export interface RuleSet {
  id: string;
  name: string;
  /** For a rule set, only those on top of the company standard */
  checks: Check[];
  /** What the AI is told about the projects of a rule set. Empty for the company standard. */
  instructions: string;
  version: number;
  updatedAt: string;
}

export interface RuleProject {
  id: string;
  key: string;
  name: string;
  /** Null for the company standard */
  ruleSetId: string | null;
}

/** A ticket with a score between the two goes to a person. */
export interface ScoreLimits {
  rejectedUpTo: number;
  readyFrom: number;
}

export interface QualityRules {
  standard: RuleSet;
  ruleSets: RuleSet[];
  projects: RuleProject[];
  limits: ScoreLimits;
}

export interface RuleSetPayload {
  name: string;
  checks: Check[];
  instructions: string;
  projectIds: string[];
}

export interface PreviewPayload {
  standard?: boolean;
  checks: Check[];
  projectIds?: string[];
}

export interface PreviewOutcome {
  met: number;
  total: number;
  score: number;
  next: JiraTicketStatus;
}

export interface RulesPreview {
  projects: number;
  tickets: { key: string; title: string; before: PreviewOutcome; after: PreviewOutcome }[];
}
