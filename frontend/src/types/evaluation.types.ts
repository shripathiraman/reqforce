export interface EvaluationMetricResult {
  score: number;
  passed: boolean;
  reason: string;
}

export interface TriggerEvaluationResponse {
  runId: string;
  testCaseCount: number;
  estimatedCostEuro: number;
  estimatedDurationSeconds: number;
  status: 'queued' | 'processing' | 'completed' | 'failed';
  metricSet: 'lite' | 'full';
}

export interface LatestEvaluationResult {
  testCaseId: string;
  runId: string;
  overallScore: number;
  passed: boolean;
  evaluatedAt: string;
  metrics: Record<string, EvaluationMetricResult>;
  costEuro: number;
  modelUsed: string | null;
}

export interface EvaluationRunResultItem {
  testCaseId: string;
  testCaseRef: string | null;
  title: string | null;
  overallScore: number;
  passed: boolean;
  metrics: Record<string, EvaluationMetricResult>;
  costEuro: number;
  evalDurationMs: number;
  modelUsed: string | null;
  evaluatedAt: string;
}

export interface EvaluationRun {
  runId: string;
  status: 'queued' | 'processing' | 'completed' | 'failed';
  startedAt: string | null;
  completedAt: string | null;
  metricSet: 'lite' | 'full';
  testCaseCount: number;
  passedCount: number;
  failedCount: number;
  averageScore: number | null;
  actualCostEuro: number;
  errorMessage: string | null;
  results: EvaluationRunResultItem[];
}

export interface TriggerEvaluationPayload {
  testCaseIds: string[];
  metricSet?: 'lite' | 'full';
  priority?: 'low' | 'normal' | 'high';
}
