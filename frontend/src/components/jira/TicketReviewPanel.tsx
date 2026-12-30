import { ReviewDecisionForm } from '@/components/shared/ReviewDecisionForm';
import { useAuth } from '@/providers/AuthProvider';
import type { JiraTicket } from '@/types/jira.types';

/** Shown on a ticket whose score alone does not settle what happens to it. */
export function TicketReviewPanel({ ticket }: { ticket: JiraTicket }) {
  const { user } = useAuth();
  const canDecide = user?.role === 'admin' || user?.role === 'qa_lead';
  const reason = ticket.requirementEvaluation?.hitlReason;

  return (
    <section aria-labelledby="review-heading" className="space-y-3 rounded-md border bg-muted/40 p-4">
      <h3 id="review-heading" className="text-sm font-semibold text-foreground">
        {canDecide ? 'Your decision is needed' : 'Waits for a decision'}
      </h3>
      <p className="text-sm text-foreground">
        The requirement scored {ticket.requirementScorePct ?? 0}%.
        {reason ? ` ${reason}.` : ' That is not enough to generate test cases without a person.'}
      </p>
      {canDecide ? (
        <ReviewDecisionForm
          key={ticket.id}
          target={{ ticketId: ticket.id }}
          name={ticket.jiraKey}
        />
      ) : (
        <p className="text-sm text-muted-foreground">
          A QA lead or an admin decides whether test cases are generated.
        </p>
      )}
    </section>
  );
}
