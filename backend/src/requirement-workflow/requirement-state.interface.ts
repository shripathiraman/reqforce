/**
 * RequirementState — shared object passed through every LangGraph node.
 * Each node receives the current state, does its work, and returns a partial
 * update that is merged back into the state by the graph runtime.
 */
export interface ParsedRequirement {
  title: string;
  description: string;
  acceptanceCriteria: string[];
  preconditions?: string[];
  constraints?: string[];
  priority?: string;
  module?: string;
  issueType?: string;
  rawJiraKey?: string;
}

export interface ScoringResult {
  score: number;         // 0-100
  rulesScore: number;    // Raw rule engine score
  llmAdjustment: number; // LLM adjustment (-1, 0, +1)
  reasoning: string;
  appliedRules: string[];
  improvements: string[];
  improvementStrategy: 'QUICK_FIX' | 'MAJOR_REVISION' | 'READY';
  langfuseTraceId?: string;
}

export interface GeneratedTestCase {
  id?: string;
  title: string;
  description?: string;
  type: string;
  priority: string;
  steps: { action: string; expectedResult: string }[];
  preconditions?: string;
}

export interface EvaluationResult {
  testCaseId?: string;
  score: number;
  metrics: Record<string, number>;
  reasoning?: string;
}

export type WorkflowAction = 'approve' | 'hitl' | 'reject';

export interface RequirementState {
  // ── Identifiers ──────────────────────────────────────────────
  workflowStateId: string;
  jiraTicketId: string;
  tenantId: string;
  projectId: string;
  userId: string;
  userRole: string;

  // ── Langfuse tracing ─────────────────────────────────────────
  langfuseTraceId?: string;

  // ── Extraction ───────────────────────────────────────────────
  rawRequirement?: {
    summary: string;
    description: string | null;
    acceptanceCriteria: string[] | null;
    priority?: string | null;
    issueType?: string | null;
    module?: string | null;
  };

  // ── Parsing ──────────────────────────────────────────────────
  extractedFields?: ParsedRequirement;

  // ── Scoring ──────────────────────────────────────────────────
  scoringResult?: ScoringResult;
  nextAction?: WorkflowAction;

  // ── HITL ─────────────────────────────────────────────────────
  hitlReviewId?: string;
  hitlAssignee?: string;
  hitlDecision?: 'approved' | 'rejected' | 'requested_changes';

  // ── Generation ───────────────────────────────────────────────
  generatedTestCases?: GeneratedTestCase[];
  generationJobId?: string;

  // ── Evaluation ───────────────────────────────────────────────
  evaluationResults?: EvaluationResult[];
  overallEvalScore?: number;

  // ── Export ───────────────────────────────────────────────────
  exportStatus?: 'pending' | 'success' | 'failed';
  exportJobId?: string;

  // ── Error handling ───────────────────────────────────────────
  errors: string[];
  retryCount: number;
  lastError?: string;
}

export function createInitialState(
  workflowStateId: string,
  jiraTicketId: string,
  tenantId: string,
  projectId: string,
  userId: string,
  userRole: string,
): RequirementState {
  return {
    workflowStateId,
    jiraTicketId,
    tenantId,
    projectId,
    userId,
    userRole,
    errors: [],
    retryCount: 0,
  };
}
