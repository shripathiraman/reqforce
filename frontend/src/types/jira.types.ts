/**
 * Jira ticket and project related types
 */

export type JiraTicketStatus =
  | 'ready_for_parsing'
  | 'parsing'
  | 'scoring'
  | 'review_required'
  | 'generation_queued'
  | 'generating'
  | 'generated'
  | 'rejected'
  | 'needs_fix'
  | 'cancelled'
  | 'reprocessing_required'
  // Legacy
  | 'new'
  | 'updated'
  | 'completed'
  | 'ready_for_generation'
  | 'skipped';

export interface JiraConnection {
  address: string;
  isConfigured: boolean;
  /** 0 is off */
  intervalMinutes: number;
  lastRunAt: string | null;
  errors: { projectKey: string; error: string }[];
}

export interface JiraWorkspaceConfig {
  jiraBaseUrl: string;
  serviceAccountEmail: string;
  serviceAccountToken: string;
  isConfigured: boolean;
}

export interface RequirementDimensionScore {
  score: number;
  max: number;
  notes: string;
}

export interface CheckResult {
  name: string;
  met: boolean;
  mustHave: boolean;
  /** What a missed check looks for */
  needs?: string;
}

export interface RequirementEvaluation {
  totalScore: number;
  totalPct: number;
  breakdown: {
    title: RequirementDimensionScore;
    businessValue: RequirementDimensionScore;
    acceptanceCriteria: RequirementDimensionScore;
    clarityConstraints: RequirementDimensionScore;
  };
  /** Missing on scores from before the quality rules */
  checks?: CheckResult[];
  ruleSet?: string;
  improvements: string[];
  revisedStoryProposal: string;
  autoGenerateTriggered: boolean;
  // Hybrid scoring details (populated when hybrid engine is active)
  rulesScore?: number;
  llmAdjustment?: number;
  confidence?: number;
  improvementStrategy?: 'QUICK_FIX' | 'MAJOR_REVISION' | 'READY';
  llmAnalysis?: string;
  langfuseTraceId?: string;
  /** Missing if the server has no address for traces */
  langfuseTraceUrl?: string;
  // HITL flag — set when LLM confidence dropped below the configured threshold
  hitlRequired?: boolean;
  hitlReason?: string;
}

/** What the score leads to, as the API decides it from the company's limits */
export type RequirementScoreLabel = 'Ready' | 'Needs a person' | 'Too low' | 'Unscored';

export interface JiraTicket {
  id: string;
  jiraKey: string;
  summary: string;
  description?: string;
  projectKey: string;
  jiraId?: string;
  status: JiraTicketStatus;
  priority: string;
  assignee?: string;
  reporter?: string;
  module?: string;
  acceptanceCriteria?: string[];
  storyPoints?: number;
  issueType?: string;
  labels?: string[];
  customFields?: Record<string, unknown>;
  fetchedAt: string;
  updatedAt: string;
  externalUrl?: string;
  jiraStatus?: string;
  rawContent?: Record<string, unknown>;
  parsedFields?: {
    storyId?: string;
    title?: string;
    module?: string;
    description?: string;
    acceptanceCriteria?: string[];
  };
  requirementScore?: number | null;
  requirementScorePct?: number | null;
  requirementScoreLabel?: RequirementScoreLabel;
  requirementScoredAt?: string | null;
  requirementEvaluation?: RequirementEvaluation | null;
  parseRetryCount?: number;
  scoreRetryCount?: number;
  lastError?: string | null;
  contentChangedAt?: string | null;
  parsedAt?: string | null;
}

export interface JiraComment {
  author: { name: string; avatarUrl?: string };
  created: string;
  body: string;
}

export interface JiraAttachment {
  filename: string;
  url: string;
  size: number;
}

export interface TicketFilters {
  search?: string;
  projectKey?: string;
  status?: JiraTicketStatus;
  issueType?: string;
  priority?: string;
  startDate?: string;
  endDate?: string;
  reqScoreLabel?: RequirementScoreLabel;
  page?: number;
  limit?: number;
  pageSize?: number;
}

export interface JiraTicketStats {
  total: number;
  ready: number;
  new: number;
  generated: number;
  inProgress: number;
  failed: number;
  lastSyncedAt: string | null;
  lastSyncedBy: string | null;
}

export interface TicketDetail extends JiraTicket {
  parseResults?: {
    module: string;
    acceptanceCriteria: string[];
    storyPoints: number;
  };
  generationHistory?: {
    jobId: string;
    generatedAt: string;
    testCaseCount: number;
  }[];
}

export interface JiraWebhookPayload {
  issue: {
    id: string;
    key: string;
    fields: {
      summary: string;
      description: string;
      project: { key: string };
      status: { name: string };
      priority: { name: string };
      assignee: { emailAddress: string } | null;
      reporter: { emailAddress: string } | null;
    };
  };
  changelog?: {
    items: Array<{
      field: string;
      fromString: string;
      toString: string;
    }>;
  };
}

export type ConditionOperator =
  | 'isEmpty'
  | 'isNotEmpty'
  | 'equals'
  | 'notEquals'
  | 'contains'
  | 'hasLabel';

export interface SkipCondition {
  field: string;
  operator: ConditionOperator;
  value?: string;
}

export type SystemColumn =
  | 'acceptanceCriteria'
  | 'module'
  | 'storyPoints'
  | 'sprint'
  | 'description'
  | 'summary';

export type FieldRole = 'primary' | 'context' | 'excluded';

export interface FieldAssignment {
  id: string;
  role: FieldRole;
  mapTo?: SystemColumn;
}

export interface ProjectSettings {
  /** An empty list lets every type or status through */
  allowedIssueTypes: string[];
  triggerStatuses: string[];
  syncMode: 'auto' | 'manual';
  /** An empty list sends the usual fields to AI */
  fieldsToExtract: FieldAssignment[];
  conditions: SkipCondition[];
}

export interface JiraProject extends ProjectSettings {
  id: string;
  projectKey: string;
  projectName: string;
  pollingEnabled: boolean;
  ticketCount: number;
  lastSyncedAt: string | null;
  createdAt: string;
}

/** What is left out stays as it is */
export type UpdateProjectPayload = Partial<ProjectSettings> & {
  /** The BA / QAs and viewers who may see the project */
  memberIds?: string[];
};

export type CreateProjectPayload = ProjectSettings & {
  projectKey: string;
  projectName: string;
};

export interface AvailableProject {
  key: string;
  name: string;
}

export interface JiraField {
  id: string;
  name: string;
  custom: boolean;
}

export interface ProjectChoices {
  issueTypes: string[];
  statuses: string[];
  fields: JiraField[];
}

/** A BA / QA or viewer. Admins and lead BAs see every project. */
export interface ProjectPerson {
  id: string;
  name: string;
  email: string;
  role: 'qa_tester' | 'viewer';
  projects: string[];
}

export interface PromptPreview {
  xml: string;
  sampleTicketKey: string | null;
  fieldBreakdown: { primary: string[]; context: string[]; excluded: string[] };
  emptyFields: string[];
}
