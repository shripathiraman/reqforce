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
  /** What changed since the ticket was scored */
  outdatedBecause?: ('rules' | 'ticket')[];
}

/** The API tries a slow or failing AI provider again, and then the other one. */
const SCORING_TIMEOUT_MS = 3 * 60 * 1000;

export const requirementScoringService = {
  scoreTicket: async (ticketId: string): Promise<ScoreTicketResponse> => {
    const response = await apiClient.post<ScoreTicketResponse>(
      endpoints.requirementScoring.score(ticketId),
      {},
      { timeout: SCORING_TIMEOUT_MS },
    );
    return response.data;
  },

  simulateTicket: async (ticketId: string, descriptionOverride: string): Promise<ScoreTicketResponse> => {
    const response = await apiClient.post<ScoreTicketResponse>(
      endpoints.requirementScoring.simulate(ticketId),
      { descriptionOverride },
      { timeout: SCORING_TIMEOUT_MS },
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
