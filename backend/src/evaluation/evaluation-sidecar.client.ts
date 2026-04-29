import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface SidecarBatchItem {
  test_case: {
    test_case_id: number | string;
    title: string;
    expected_result?: string | null;
    module?: string | null;
    type?: string | null;
    priority?: string | null;
    tags?: string[];
    steps: Array<{
      step: number;
      action: string;
      data?: string | null;
      expected_result?: string | null;
    }>;
  };
  requirement_text: string;
  acceptance_criteria: string[];
  jira_description?: string | null;
}

export interface SidecarMetricResult {
  score: number;
  passed: boolean;
  reason: string;
}

export interface SidecarEvaluationResult {
  test_case_id: number | string;
  metrics: Record<string, SidecarMetricResult>;
  overall_score: number;
  passed: boolean;
  cost_euro: number;
  eval_duration_ms: number;
  model_used: string;
  prompt_tokens: number;
  completion_tokens: number;
  engine: 'deepeval' | 'heuristic';
}

export interface SidecarBatchResponse {
  results: SidecarEvaluationResult[];
  total_duration_ms: number;
  cost_euro: number;
  failed_count: number;
  metadata: {
    metric_set: string;
    model: string;
    timestamp: string;
    engine: 'deepeval' | 'heuristic';
  };
}

@Injectable()
export class EvaluationSidecarClient {
  constructor(private readonly configService: ConfigService) {}

  async evaluateBatch(items: SidecarBatchItem[], metricNames: string[]): Promise<SidecarBatchResponse> {
    const baseUrl = this.configService.get<string>('EVAL_SERVICE_URL', 'http://localhost:8100');
    const response = await fetch(`${baseUrl}/evaluate/batch`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ items, metricNames, metric_names: metricNames, concurrency: 4 }),
    });

    if (!response.ok) {
      const message = await response.text();
      throw new ServiceUnavailableException(`Evaluation sidecar failed: ${message}`);
    }

    return (await response.json()) as SidecarBatchResponse;
  }
}
