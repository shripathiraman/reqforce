/**
 * Generation Service
 * Handles test case generation queue operations
 */

import { apiClient } from './api.client';
import { endpoints } from '@/config/api.config';
import type { GenerationJob, GenerationQueueFilters, GenerationQueueStats, TriggerGenerationPayload, BulkGenerationPayload } from '@/types/generation.types';
import type { PaginatedResponse } from '@/types/api.types';

type GenerationJobRecord = {
  id?: string;
  ticketId?: string;
  ticketKey?: string;
  ticketSummary?: string;
  userId?: string;
  status?: GenerationJob['status'];
  progress?: {
    stage?: GenerationJob['stage'];
    progress?: number;
    testCasesGenerated?: number;
    positiveCount?: number;
    negativeCount?: number;
    boundaryCount?: number;
    edgeCaseCount?: number;
    inputTokens?: number;
    outputTokens?: number;
    estimatedCostEur?: number;
    estimatedCompletionTime?: string;
    errorDetails?: Record<string, unknown>;
    coverageSummary?: { uncovered?: string[] };
  };
  startedAt?: string;
  completedAt?: string;
  errorMessage?: string;
  createdAt?: string;
  updatedAt?: string;
  retryCount?: number;
};

type GenerationQueueResponse = {
  data?: GenerationJobRecord[];
  pagination?: PaginatedResponse<GenerationJob>['pagination'];
};

type TriggerJobRecord = {
  jobId?: string;
  ticketId?: string;
  ticketKey?: string;
  queuedAt?: string;
};

type TriggerResponse = {
  jobs?: TriggerJobRecord[];
};

const normalizeJob = (job: GenerationJobRecord): GenerationJob => {
  const progressData = job.progress ?? {};

  return {
    id: job.id,
    ticketId: job.ticketId,
    ticketKey: job.ticketKey,
    ticketSummary: job.ticketSummary,
    userId: job.userId,
    status: job.status,
    stage: progressData.stage,
    progress: Number(progressData.progress ?? 0),
    testCasesGenerated: Number(progressData.testCasesGenerated ?? 0),
    positiveCount: Number(progressData.positiveCount ?? 0),
    negativeCount: Number(progressData.negativeCount ?? 0),
    boundaryCount: Number(progressData.boundaryCount ?? 0),
    edgeCaseCount: Number(progressData.edgeCaseCount ?? 0),
    uncoveredCriteria: progressData.coverageSummary?.uncovered ?? [],
    inputTokens: Number(progressData.inputTokens ?? 0),
    outputTokens: Number(progressData.outputTokens ?? 0),
    estimatedCostEur: Number(progressData.estimatedCostEur ?? 0),
    startedAt: job.startedAt ?? undefined,
    completedAt: job.completedAt ?? undefined,
    estimatedCompletionTime: progressData.estimatedCompletionTime ?? undefined,
    errorMessage: job.errorMessage ?? undefined,
    errorDetails: progressData.errorDetails ?? undefined,
    queuedBy: job.userId,
    queuedAt: job.createdAt,
    updatedAt: job.updatedAt,
    retryCount: job.retryCount ?? 0,
  };
};

export const generationService = {
  /**
   * Get generation queue with status filtering
   */
  getQueue: async (filters?: GenerationQueueFilters): Promise<PaginatedResponse<GenerationJob>> => {
    const response = await apiClient.get<GenerationQueueResponse>(endpoints.generation.queue, {
      params: filters,
    });
    return {
      data: Array.isArray(response.data?.data) ? response.data.data.map(normalizeJob) : [],
      items: Array.isArray(response.data?.data) ? response.data.data.map(normalizeJob) : [],
      total: Number(response.data?.pagination?.total ?? 0),
      page: Number(response.data?.pagination?.page ?? 1),
      limit: Number(response.data?.pagination?.pageSize ?? filters?.limit ?? 20),
      pagination: response.data?.pagination,
    };
  },

  /**
   * Get specific job details
   */
  getJobDetail: async (jobId: string): Promise<GenerationJob> => {
    const response = await apiClient.get<GenerationJobRecord>(endpoints.generation.jobDetail(jobId));
    return normalizeJob(response.data);
  },

  /**
   * Get queue summary statistics
   */
  getQueueStats: async (): Promise<GenerationQueueStats> => {
    const response = await apiClient.get<GenerationQueueStats>(endpoints.generation.stats);
    return response.data;
  },

  /**
   * Trigger generation for a single ticket
   */
  triggerGeneration: async (payload: TriggerGenerationPayload): Promise<GenerationJob> => {
    const response = await apiClient.post<TriggerResponse>(endpoints.generation.trigger, payload);
    const firstJob = response.data?.jobs?.[0];

    return {
      id: firstJob?.jobId,
      ticketId: firstJob?.ticketId,
      ticketKey: firstJob?.ticketKey,
      status: 'queued',
      progress: 0,
      testCasesGenerated: 0,
      positiveCount: 0,
      negativeCount: 0,
      boundaryCount: 0,
      edgeCaseCount: 0,
      uncoveredCriteria: [],
      inputTokens: 0,
      outputTokens: 0,
      estimatedCostEur: 0,
      queuedAt: firstJob?.queuedAt ?? new Date().toISOString(),
      updatedAt: firstJob?.queuedAt ?? new Date().toISOString(),
    };
  },

  /**
   * Trigger bulk generation for multiple tickets
   */
  triggerBulkGeneration: async (payload: BulkGenerationPayload): Promise<GenerationJob[]> => {
    const response = await apiClient.post<TriggerResponse>(endpoints.generation.triggerBulk, payload);
    return Array.isArray(response.data?.jobs)
      ? response.data.jobs.map((job) => ({
          id: job.jobId,
          ticketId: job.ticketId,
          ticketKey: job.ticketKey,
          status: 'queued' as const,
          progress: 0,
          testCasesGenerated: 0,
          positiveCount: 0,
          negativeCount: 0,
          boundaryCount: 0,
          edgeCaseCount: 0,
          uncoveredCriteria: [],
          inputTokens: 0,
          outputTokens: 0,
          estimatedCostEur: 0,
          queuedAt: job.queuedAt ?? new Date().toISOString(),
          updatedAt: job.queuedAt ?? new Date().toISOString(),
        }))
      : [];
  },

  queueBatch: async (payload: BulkGenerationPayload): Promise<{ queued: number; jobIds: string[] }> => {
    const response = await apiClient.post<{ queued: number; jobIds: string[] }>(endpoints.generation.batch, payload);
    return response.data;
  },

  /**
   * Cancel a generation job
   */
  cancelJob: async (jobId: string): Promise<void> => {
    await apiClient.post(endpoints.generation.cancel(jobId));
  },

  retryJob: async (jobId: string): Promise<void> => {
    await apiClient.post(endpoints.generation.retry(jobId));
  },
};
