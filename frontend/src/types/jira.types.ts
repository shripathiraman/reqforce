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

export interface JiraProject {
  id: string;
  projectKey: string;
  projectName: string;
  pollingEnabled: boolean;
  createdAt: string;
  updatedAt?: string;
  ticketCount?: number;
  lastSyncedAt?: string | null;
}

export interface JiraPolling {
  /** 0 is off */
  intervalMinutes: number;
  lastRunAt: string | null;
  errors: { projectKey: string; error: string }[];
}

export interface ProjectMember {
  userId: string;
  addedAt: string;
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
  // HITL flag — set when LLM confidence dropped below the configured threshold
  hitlRequired?: boolean;
  hitlReason?: string;
}

export type RequirementScoreLabel = 'Auto-Generate Ready' | 'Needs Improvement' | 'Poor' | 'Unscored';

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

export interface AddProjectPayload {
  projectKey: string;
  projectName: string;
  pollingEnabled?: boolean;
}

export interface UpdateProjectPayload {
  projectKey?: string;
  projectName?: string;
  pollingEnabled?: boolean;
}

export type ConditionOperator =
  | 'isEmpty'
  | 'isNotEmpty'
  | 'equals'
  | 'notEquals'
  | 'contains'
  | 'hasLabel';

export interface SkipCondition {
  id?: string; // For React keys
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


export interface JiraProjectConfig {
  id: string;
  projectKey: string;
  allowedIssueTypes: string[];
  triggerStatuses: string[];
  syncMode: 'auto' | 'manual';
  fieldsToExtract: FieldAssignment[];
  conditions: SkipCondition[];
  createdAt: string;
  updatedAt: string;
}

export interface SaveProjectConfigPayload {
  issueTypes?: string[];
  statusTriggers?: string[];
  syncMode?: 'auto' | 'manual';
  fieldsToExtract?: FieldAssignment[];
  conditions?: SkipCondition[];
}

export interface JiraProjectMetaIssueType {
  name: string;
  iconUrl?: string;
}

export interface JiraProjectMetaStatus {
  name: string;
  statusCategory?: string;
}

export interface JiraProjectMetaField {
  id: string;
  name: string;
  custom: boolean;
}

export interface JiraProjectMeta {
  projectKey: string;
  issueTypes: JiraProjectMetaIssueType[];
  statuses: JiraProjectMetaStatus[];
  fields: JiraProjectMetaField[];
}

// ─── Webhook Types ───────────────────────────────────────

export type JiraWebhookEvent =
  | 'jira:issue_created'
  | 'jira:issue_updated'
  | 'jira:issue_deleted'
  | 'jira:sprint_started'
  | 'jira:sprint_closed';

export interface JiraWebhookRegistration {
  id: string;
  name: string;
  callbackUrl: string;
  events: JiraWebhookEvent[];
  projectKey: string | null;
  active: boolean;
  secret: string;
  triggerCount: number;
  lastTriggeredAt: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface RegisterWebhookPayload {
  name: string;
  events: JiraWebhookEvent[];
  projectKey?: string;
}

export interface UpdateWebhookPayload {
  name?: string;
  events?: JiraWebhookEvent[];
  active?: boolean;
  projectKey?: string;
}
