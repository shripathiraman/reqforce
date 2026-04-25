import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { jiraService } from '../../services/jira.service';
import type { JiraTicket } from '../../types/jira.types';

const FAILED_STAGE_MAP: Record<string, string> = {
  parsing_failed: 'Parsing',
  scoring_failed: 'Scoring',
  generation_failed: 'Generation',
};

function detectFailedStage(ticket: JiraTicket): string {
  if (!ticket.parsedFields) return 'Parsing';
  if (ticket.requirementScore == null) return 'Scoring';
  return 'Generation';
}

export function NeedsFixDashboard() {
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['tickets', 'needs_fix'],
    queryFn: () => jiraService.getTickets({ status: 'needs_fix', limit: 100 }),
    refetchInterval: 15_000,
  });

  const tickets = data?.data ?? [];

  const toggle = (id: string) => {
    setSelected(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const selectAll = () => setSelected(new Set(tickets.map(t => t.id)));
  const clearAll = () => setSelected(new Set());

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['tickets', 'needs_fix'] });
    queryClient.invalidateQueries({ queryKey: ['tickets'] });
  };

  const bulkAction = async (
    action: (id: string) => Promise<JiraTicket>,
    label: string,
    filter?: (t: JiraTicket) => boolean,
  ) => {
    const targets = tickets.filter(t => selected.has(t.id) && (!filter || filter(t)));
    if (targets.length === 0) {
      toast.info('No eligible tickets selected');
      return;
    }
    setBusy(true);
    const results = await Promise.allSettled(targets.map(t => action(t.id)));
    const failed = results.filter(r => r.status === 'rejected').length;
    toast.success(`${label}: ${targets.length - failed} succeeded${failed ? `, ${failed} failed` : ''}`);
    invalidate();
    clearAll();
    setBusy(false);
  };

  if (isLoading) {
    return <div className="h-32 rounded-lg bg-muted animate-pulse" />;
  }

  if (tickets.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-border p-8 text-center">
        <p className="text-sm text-muted-foreground">No tickets need fixing</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex gap-2 text-sm">
          <button className="text-primary hover:underline" onClick={selectAll}>Select all</button>
          <span className="text-muted-foreground">·</span>
          <button className="text-muted-foreground hover:underline" onClick={clearAll}>Clear</button>
          <span className="text-muted-foreground">({selected.size} selected)</span>
        </div>
        <div className="flex gap-2">
          <button
            disabled={busy || selected.size === 0}
            onClick={() => bulkAction(jiraService.reprocessTicket, 'Reprocess')}
            className="rounded-md bg-orange-500 px-3 py-1.5 text-sm text-white font-medium hover:bg-orange-600 disabled:opacity-50"
          >
            Bulk Reprocess
          </button>
          <button
            disabled={busy || selected.size === 0}
            onClick={() =>
              bulkAction(jiraService.requeueTicket, 'Re-queue', t => !!t.parsedFields)
            }
            className="rounded-md bg-indigo-600 px-3 py-1.5 text-sm text-white font-medium hover:bg-indigo-700 disabled:opacity-50"
          >
            Bulk Re-queue
          </button>
        </div>
      </div>

      <div className="rounded-md border border-border overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-muted/50 text-left">
              <th className="px-3 py-2 w-8">
                <input
                  type="checkbox"
                  checked={selected.size === tickets.length && tickets.length > 0}
                  onChange={e => (e.target.checked ? selectAll() : clearAll())}
                />
              </th>
              <th className="px-3 py-2 font-medium text-muted-foreground">Ticket</th>
              <th className="px-3 py-2 font-medium text-muted-foreground">Failed Stage</th>
              <th className="px-3 py-2 font-medium text-muted-foreground">Retries</th>
              <th className="px-3 py-2 font-medium text-muted-foreground">Error</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {tickets.map(ticket => (
              <tr key={ticket.id} className="hover:bg-muted/30">
                <td className="px-3 py-2">
                  <input
                    type="checkbox"
                    checked={selected.has(ticket.id)}
                    onChange={() => toggle(ticket.id)}
                  />
                </td>
                <td className="px-3 py-2">
                  <span className="font-mono font-medium text-foreground">{ticket.jiraKey}</span>
                  <p className="text-xs text-muted-foreground truncate max-w-xs">{ticket.summary}</p>
                </td>
                <td className="px-3 py-2 text-muted-foreground">{detectFailedStage(ticket)}</td>
                <td className="px-3 py-2 text-center text-muted-foreground font-mono">
                  {(ticket.parseRetryCount ?? 0) + (ticket.scoreRetryCount ?? 0)}
                </td>
                <td className="px-3 py-2 max-w-xs">
                  {ticket.lastError ? (
                    <span className="text-xs text-red-500 truncate block" title={ticket.lastError}>
                      {ticket.lastError}
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground">—</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
