import { apiClient } from './api.client';
import { endpoints } from '@/config/api.config';
import type { RequirementEvaluation, RequirementScoreLabel } from '@/types/jira.types';

export interface ScoreTicketResponse {
  ticketId: string;
  requirementScore: number;
  requirementScorePct: number;
  requirementScoreLabel: RequirementScoreLabel;
  requirementScoredAt: string;
  requirementEvaluation: RequirementEvaluation;
}

export const requirementScoringService = {
  scoreTicket: async (ticketId: string): Promise<ScoreTicketResponse> => {
    const response = await apiClient.post<ScoreTicketResponse>(
      endpoints.requirementScoring.score(ticketId),
    );
    return response.data;
  },

  simulateTicket: async (ticketId: string, descriptionOverride: string): Promise<ScoreTicketResponse> => {
    const response = await apiClient.post<ScoreTicketResponse>(
      endpoints.requirementScoring.simulate(ticketId),
      { descriptionOverride },
    );
    return response.data;
  },

  scoreBatch: async (ticketIds: string[]): Promise<{ accepted: boolean; count: number }> => {
    const response = await apiClient.post<{ accepted: boolean; count: number }>(
      endpoints.requirementScoring.batch,
      { ticketIds },
    );
    return response.data;
  },

  getEvaluation: async (ticketId: string): Promise<ScoreTicketResponse> => {
    const response = await apiClient.get<ScoreTicketResponse>(
      endpoints.requirementScoring.evaluation(ticketId),
    );
    return response.data;
  },
};
