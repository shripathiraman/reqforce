import type { RuleCondition } from './scoring-config.types';
import type { JiraTicketStatus } from './jira.types';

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
  version: number;
  updatedAt: string;
}

export interface RuleProject {
  id: string;
  key: string;
  name: string;
  /** Null for the company standard */
  ruleSetId: string | null;
  /** Set in Connector Settings. The project does not follow its rule set. */
  hasOwnChecks: boolean;
}

export interface QualityRules {
  standard: RuleSet;
  ruleSets: RuleSet[];
  projects: RuleProject[];
}

export interface RuleSetPayload {
  name: string;
  checks: Check[];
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
