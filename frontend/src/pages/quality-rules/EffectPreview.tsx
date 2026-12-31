import { Button } from '@/components/ui/button';
import { usePreviewRules } from '@/hooks/useQualityRules';
import type { PreviewOutcome, PreviewPayload } from '@/types/quality-rules.types';
import type { JiraTicketStatus } from '@/types/jira.types';
import { getErrorMessage } from '@/utils/http';

const NEXT: Partial<Record<JiraTicketStatus, string>> = {
  generation_queued: 'Test cases',
  review_required: 'Review',
  rejected: 'Rejected',
};

/** Give it a new key when the checks change, so that an old result goes away. */
export function EffectPreview({
  payload,
  hasProjects,
}: {
  payload: PreviewPayload;
  hasProjects: boolean;
}) {
  const preview = usePreviewRules();
  const tickets = preview.data?.tickets;
  const moved = tickets?.filter(({ before, after }) => before.next !== after.next).length ?? 0;

  return (
    <section aria-label="Preview">
      <Button
        variant="outline"
        size="sm"
        disabled={preview.isPending || !hasProjects}
        onClick={() => preview.mutate(payload)}
      >
        {preview.isPending ? 'Checking…' : 'Preview the effect'}
      </Button>
      <p className="mt-2 text-sm text-muted-foreground">
        {hasProjects
          ? 'Tries your changes on the last 10 scored tickets, without the AI. Nothing is saved.'
          : 'Choose a project to try your changes on its tickets.'}
      </p>
      <div role="status" className="mt-3 text-sm">
        {preview.isError && getErrorMessage(preview.error, 'The preview did not work. Try again.')}
        {tickets?.length === 0 && 'These projects have no scored tickets yet.'}
        {tickets && tickets.length > 0 &&
          (moved
            ? `${moved} of ${tickets.length} tickets would go somewhere else.`
            : `All ${tickets.length} tickets would go where they go now.`)}
      </div>
      {tickets && tickets.length > 0 && (
        <table className="mt-3 w-full text-left text-sm">
          <thead className="text-muted-foreground">
            <tr>
              <th scope="col" className="pb-2 font-medium">Ticket</th>
              <th scope="col" className="pb-2 font-medium">Now</th>
              <th scope="col" className="pb-2 font-medium">After saving</th>
            </tr>
          </thead>
          <tbody className="divide-y border-t">
            {tickets.map((ticket) => (
              <tr key={ticket.key} className="align-top">
                <th scope="row" className="py-2 pr-4 font-normal">
                  <span className="font-medium">{ticket.key}</span>
                  <span className="line-clamp-2 text-muted-foreground">{ticket.title}</span>
                </th>
                <Result outcome={ticket.before} />
                <Result outcome={ticket.after} changed={ticket.before.next !== ticket.after.next} />
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

function Result({ outcome, changed = false }: { outcome: PreviewOutcome; changed?: boolean }) {
  return (
    <td className="py-2 pr-4">
      <span className={changed ? 'font-semibold' : undefined}>{NEXT[outcome.next] ?? outcome.next}</span>
      <span className="block text-muted-foreground">
        {outcome.met} of {outcome.total} checks
      </span>
    </td>
  );
}
