export type WorkflowStatus = 'running' | 'waiting_hitl' | 'completed' | 'failed';

export type WorkflowNode =
  | 'extract'
  | 'parse'
  | 'score'
  | 'hitl_review'
  | 'generate'
  | 'evaluate'
  | 'export'
  | 'completed'
  | 'error_handler';

export interface WorkflowState {
  id: string;
  tenantId: string;
  jiraTicketId: string;
  workflowState: Record<string, unknown>;
  currentNode: WorkflowNode;
  previousNodes: string[];
  status: WorkflowStatus;
  nextAction: string | null;
  retryCount: number;
  lastError: string | null;
  langfuseTraceId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StartWorkflowResponse {
  workflowStateId: string;
}
