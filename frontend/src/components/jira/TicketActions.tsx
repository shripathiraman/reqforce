import { useState } from 'react';
import { toast } from 'sonner';
import { jiraService } from '../../services/jira.service';
import type { JiraTicket } from '../../types/jira.types';

interface TicketActionsProps {
  ticket: JiraTicket;
  onUpdated: (ticket: JiraTicket) => void;
}

export function TicketActions({ ticket, onUpdated }: TicketActionsProps) {
  const [busy, setBusy] = useState(false);
  const [reviewComment, setReviewComment] = useState('');
  const [showReviewForm, setShowReviewForm] = useState(false);

  const run = async (action: () => Promise<JiraTicket>, label: string) => {
    setBusy(true);
    try {
      const updated = await action();
      onUpdated(updated);
      toast.success(`${label} successful`);
    } catch (err: any) {
      toast.error(`${label} failed: ${err?.response?.data?.message ?? err.message}`);
    } finally {
      setBusy(false);
    }
  };

  const btnBase =
    'inline-flex items-center rounded-md px-3 py-1.5 text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed transition-colors';

  const { status, parsedFields } = ticket;

  if (status === 'review_required') {
    return (
      <div className="flex flex-col gap-2">
        {showReviewForm ? (
          <>
            <textarea
              className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm resize-none"
              rows={2}
              placeholder="Optional comment..."
              value={reviewComment}
              onChange={e => setReviewComment(e.target.value)}
            />
            <div className="flex gap-2">
              <button
                disabled={busy}
                className={`${btnBase} bg-green-600 text-white hover:bg-green-700`}
                onClick={() =>
                  run(
                    () => jiraService.reviewTicket(ticket.id, 'approved', reviewComment || undefined),
                    'Approve',
                  )
                }
              >
                Approve
              </button>
              <button
                disabled={busy}
                className={`${btnBase} bg-red-600 text-white hover:bg-red-700`}
                onClick={() =>
                  run(
                    () => jiraService.reviewTicket(ticket.id, 'rejected', reviewComment || undefined),
                    'Reject',
                  )
                }
              >
                Reject
              </button>
              <button
                className={`${btnBase} bg-secondary text-secondary-foreground hover:bg-secondary/80`}
                onClick={() => setShowReviewForm(false)}
              >
                Cancel
              </button>
            </div>
          </>
        ) : (
          <button
            disabled={busy}
            className={`${btnBase} bg-amber-500 text-white hover:bg-amber-600`}
            onClick={() => setShowReviewForm(true)}
          >
            Review
          </button>
        )}
      </div>
    );
  }

  if (status === 'needs_fix') {
    return (
      <div className="flex gap-2 flex-wrap">
        <button
          disabled={busy}
          className={`${btnBase} bg-orange-500 text-white hover:bg-orange-600`}
          onClick={() => run(() => jiraService.reprocessTicket(ticket.id), 'Reprocess')}
        >
          Reprocess
        </button>
        {parsedFields && (
          <button
            disabled={busy}
            className={`${btnBase} bg-indigo-600 text-white hover:bg-indigo-700`}
            onClick={() => run(() => jiraService.requeueTicket(ticket.id), 'Re-queue')}
          >
            Re-queue
          </button>
        )}
      </div>
    );
  }

  if (status === 'generated' || status === 'completed') {
    return (
      <button
        disabled={busy}
        className={`${btnBase} bg-orange-500 text-white hover:bg-orange-600`}
        onClick={() => run(() => jiraService.reprocessTicket(ticket.id), 'Reprocess')}
      >
        Reprocess
      </button>
    );
  }

  const cancellable: string[] = [
    'ready_for_parsing',
    'parsing',
    'scoring',
    'review_required',
    'generation_queued',
    'generating',
  ];
  if (cancellable.includes(status)) {
    return (
      <button
        disabled={busy}
        className={`${btnBase} bg-gray-500 text-white hover:bg-gray-600`}
        onClick={() => run(() => jiraService.cancelTicket(ticket.id), 'Cancel')}
      >
        Cancel
      </button>
    );
  }

  return null;
}
