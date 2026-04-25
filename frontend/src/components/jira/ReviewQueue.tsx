import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { jiraService } from '../../services/jira.service';
import { ScoreBreakdown } from './ScoreBreakdown';
import type { JiraTicket } from '../../types/jira.types';

export function ReviewQueue() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['tickets', 'review_required'],
    queryFn: () => jiraService.getTickets({ status: 'review_required', limit: 50 }),
    refetchInterval: 10_000,
  });

  const tickets = data?.data ?? [];

  if (isLoading) {
    return (
      <div className="space-y-3">
        {[1, 2].map(i => (
          <div key={i} className="h-24 rounded-lg bg-muted animate-pulse" />
        ))}
      </div>
    );
  }

  if (tickets.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-border p-8 text-center">
        <p className="text-sm text-muted-foreground">No tickets awaiting review</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {tickets.map(ticket => (
        <ReviewCard
          key={ticket.id}
          ticket={ticket}
          onUpdated={() => {
            queryClient.invalidateQueries({ queryKey: ['tickets', 'review_required'] });
            queryClient.invalidateQueries({ queryKey: ['tickets'] });
          }}
        />
      ))}
    </div>
  );
}

function ReviewCard({ ticket, onUpdated }: { ticket: JiraTicket; onUpdated: () => void }) {
  const [expanded, setExpanded] = useState(false);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);

  const decide = async (decision: 'approved' | 'rejected') => {
    setBusy(true);
    try {
      await jiraService.reviewTicket(ticket.id, decision, comment || undefined);
      toast.success(`Ticket ${ticket.jiraKey} ${decision}`);
      onUpdated();
    } catch (err: any) {
      toast.error(`Review failed: ${err?.response?.data?.message ?? err.message}`);
    } finally {
      setBusy(false);
    }
  };

  const pct = ticket.requirementScorePct ?? 0;

  return (
    <div className="rounded-lg border border-amber-200 bg-amber-50/50 dark:border-amber-800 dark:bg-amber-900/10 p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-mono text-sm font-semibold text-amber-700 dark:text-amber-400">
              {ticket.jiraKey}
            </span>
            <span
              className={`text-xs font-medium px-1.5 py-0.5 rounded ${
                pct >= 60 ? 'bg-amber-100 text-amber-700' : 'bg-red-100 text-red-700'
              }`}
            >
              {pct}%
            </span>
          </div>
          <p className="mt-0.5 text-sm text-foreground truncate">{ticket.summary}</p>
        </div>
        <button
          className="text-xs text-primary hover:underline shrink-0"
          onClick={() => setExpanded(v => !v)}
        >
          {expanded ? 'Hide' : 'Details'}
        </button>
      </div>

      {expanded && ticket.requirementEvaluation && (
        <div className="mt-4 border-t border-amber-200 dark:border-amber-800 pt-4">
          <ScoreBreakdown evaluation={ticket.requirementEvaluation} scorePct={pct} />
        </div>
      )}

      <div className="mt-3 space-y-2">
        <textarea
          className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm resize-none"
          rows={2}
          placeholder="Optional comment..."
          value={comment}
          onChange={e => setComment(e.target.value)}
        />
        <div className="flex gap-2">
          <button
            disabled={busy}
            onClick={() => decide('approved')}
            className="flex-1 rounded-md bg-green-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-green-700 disabled:opacity-50"
          >
            Approve
          </button>
          <button
            disabled={busy}
            onClick={() => decide('rejected')}
            className="flex-1 rounded-md bg-red-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
          >
            Reject
          </button>
        </div>
      </div>
    </div>
  );
}
