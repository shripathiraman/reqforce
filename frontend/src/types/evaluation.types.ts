export interface EvaluationMetricResult {
  score: number;
  passed: boolean;
  reason: string;
}

export interface TriggerEvaluationResponse {
  runId: string;
  testCaseCount: number;
  averageScore: number | null;
  status: 'completed';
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

export interface TriggerEvaluationPayload {
  testCaseIds: string[];
  metricSet?: 'lite' | 'full';
}
