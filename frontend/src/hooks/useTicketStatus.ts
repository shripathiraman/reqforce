import { useQuery } from '@tanstack/react-query';
import { jiraService } from '../services/jira.service';
import type { JiraTicketStatus } from '../types/jira.types';

const ACTIVE_STATES: JiraTicketStatus[] = [
  'ready_for_parsing',
  'parsing',
  'scoring',
  'generation_queued',
  'generating',
];

export function useTicketStatus(ticketId: string) {
  return useQuery({
    queryKey: ['ticket', ticketId],
    queryFn: () => jiraService.getTicketDetail(ticketId),
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return status && ACTIVE_STATES.includes(status as JiraTicketStatus) ? 3000 : false;
    },
    staleTime: 0,
  });
}
