import type { TestCaseType } from './test-case.types';

/**
 * Test case generation job related types
 */

export type GenerationStatus = 'queued' | 'processing' | 'completed' | 'failed' | 'cancelled';
export type GenerationStage = 
  | 'queued'
  | 'parsing'
  | 'auto-parsing'
  | 'starting'
  | 'budget_check'
  | 'building_prompt'
  | 'generating'
  | 'generating_positive'
  | 'generating_negative'
  | 'generating_boundary'
  | 'generating_edge_case'
  | 'validating'
  | 'storing'
  | 'formatting'
  | 'completed'
  | 'failed'
  | 'complete';

export interface GenerationProgress {
  jobId: string;
  ticketKey: string;
  stage: GenerationStage;
  percentage: number;
  stageStartTime: string;
  estimatedTimeRemaining?: number;
}

export interface GenerationJob {
  id: string;
  ticketId: string;
  ticketKey?: string;
  ticketSummary?: string;
  userId?: string;
  status: GenerationStatus;
  stage?: GenerationStage;
  progress: number;
  
  // Counts
  testCasesGenerated: number;
  positiveCount: number;
  negativeCount: number;
  boundaryCount: number;
  edgeCaseCount: number;
  
  /** Acceptance criteria that no test case covers. */
  uncoveredCriteria: string[];

  // Tokens
  inputTokens: number;
  outputTokens: number;
  estimatedCostEur: number;
  
  // Timing
  startedAt?: string;
  completedAt?: string;
  estimatedCompletionTime?: string;
  
  // Error handling
  errorMessage?: string;
  errorDetails?: Record<string, unknown>;
  
  // Metadata
  queuedBy?: string;
  queuedAt: string;
  updatedAt: string;
  retryCount?: number;
}

export interface GenerationQueueFilters {
  status?: GenerationStatus;
  projectKey?: string;
  ticketKey?: string;
  search?: string;
  page?: number;
  pageSize?: number;
  limit?: number; // Keep limit for compatibility with service fallback
}

export interface TriggerGenerationPayload {
  ticketIds: string[];
  options?: {
    testCaseTypes?: TestCaseType[];
    priority?: 'normal' | 'high';
  };
}

export interface BulkGenerationPayload {
  ticketIds: string[];
  options?: {
    testCaseTypes?: TestCaseType[];
    priority?: 'normal' | 'high';
  };
}

export interface GenerationCompleteEvent {
  jobId: string;
  ticketKey: string;
  status: GenerationStatus;
  testCaseCount: number;
  errorMessage?: string;
}

export interface GenerationQueueStats {
  totalJobs: number;
  successRate: number;
  activeJobs: number;
  totalCost: number;
}
