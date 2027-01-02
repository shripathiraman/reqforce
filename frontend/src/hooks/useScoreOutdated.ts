import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/config/query-keys.config';
import { requirementScoringService, type ScoreTicketResponse } from '@/services/requirement-scoring.service';

/** What changed since the saved score of a ticket, and a way to say that it was scored again. */
export function useScoreOutdated(ticketId: string) {
  const queryClient = useQueryClient();
  const { data } = useQuery({
    queryKey: queryKeys.jiraTickets.score(ticketId),
    queryFn: () => requirementScoringService.getEvaluation(ticketId),
  });
  const setScored = useCallback(
    (score: ScoreTicketResponse) => queryClient.setQueryData(queryKeys.jiraTickets.score(ticketId), score),
    [queryClient, ticketId],
  );
  return { reasons: data?.outdatedBecause ?? [], setScored };
}
