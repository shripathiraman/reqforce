import { isAxiosError } from 'axios';
import { apiClient } from './api.client';
import { endpoints } from '@/config/api.config';
import type {
  EvaluationRun,
  LatestEvaluationResult,
  TriggerEvaluationPayload,
  TriggerEvaluationResponse,
} from '@/types/evaluation.types';

export const evaluationService = {
  trigger: async (payload: TriggerEvaluationPayload): Promise<TriggerEvaluationResponse> => {
    const response = await apiClient.post<TriggerEvaluationResponse>(endpoints.evaluation.trigger, payload);
    return response.data;
  },

  getRun: async (runId: string): Promise<EvaluationRun> => {
    const response = await apiClient.get<EvaluationRun>(endpoints.evaluation.run(runId));
    return response.data;
  },

  getLatestResult: async (testCaseId: string): Promise<LatestEvaluationResult | null> => {
    try {
      const response = await apiClient.get<LatestEvaluationResult>(endpoints.evaluation.latest(testCaseId));
      return response.data;
    } catch (error) {
      if (isAxiosError(error) && error.response?.status === 404) {
        return null;
      }
      throw error;
    }
  },
};
