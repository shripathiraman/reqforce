import { useId, useRef, useState } from 'react';
import { Check, Loader2, MessageSquareDiff, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useDecideReview } from '@/hooks/useHitl';
import type { HitlDecision, ReviewTarget } from '@/types/hitl.types';
import { getErrorMessage } from '@/utils/http';

const DONE: Record<HitlDecision, string> = {
  approved: 'approved. Its test cases are being generated.',
  rejected: 'rejected',
  requested_changes: 'needs changes. The person who started it is notified.',
};

/** Approve, reject or ask for changes. Used on the ticket and in the review queue. */
export function ReviewDecisionForm({ target, name }: { target: ReviewTarget; name: string }) {
  const id = useId();
  const field = useRef<HTMLTextAreaElement>(null);
  const [reason, setReason] = useState('');
  const [reasonMissing, setReasonMissing] = useState(false);
  const { mutate, isPending, variables } = useDecideReview();

  function decide(decision: HitlDecision) {
    const text = reason.trim();
    if (decision === 'requested_changes' && !text) {
      setReasonMissing(true);
      field.current?.focus();
      return;
    }
    setReasonMissing(false);
    mutate(
      { target, dto: { decision, ...(text && { reason: text }) } },
      {
        onSuccess: () => {
          setReason('');
          toast.success(`${name} ${DONE[decision]}`);
        },
        onError: (error) => toast.error(getErrorMessage(error, 'The decision was not saved')),
      },
    );
  }

  const icon = (decision: HitlDecision, Icon: React.ElementType) =>
    isPending && variables.dto.decision === decision ? (
      <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden="true" />
    ) : (
      <Icon className="mr-1.5 h-4 w-4" aria-hidden="true" />
    );

  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <Label htmlFor={`${id}-reason`}>Reason</Label>
        <Textarea
          id={`${id}-reason`}
          ref={field}
          rows={2}
          maxLength={2000}
          value={reason}
          aria-invalid={reasonMissing}
          aria-describedby={`${id}-hint`}
          onChange={(event) => {
            setReason(event.target.value);
            setReasonMissing(false);
          }}
        />
        <p
          id={`${id}-hint`}
          className={reasonMissing ? 'text-xs font-medium text-red-700 dark:text-red-400' : 'text-xs text-muted-foreground'}
        >
          {reasonMissing
            ? 'Say what must change, so that the author can fix it.'
            : 'Optional, unless you request changes.'}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={isPending} onClick={() => decide('approved')}>
          {icon('approved', Check)}
          Approve
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={isPending}
          onClick={() => decide('requested_changes')}
        >
          {icon('requested_changes', MessageSquareDiff)}
          Request changes
        </Button>
        <Button size="sm" variant="outline" disabled={isPending} onClick={() => decide('rejected')}>
          {icon('rejected', X)}
          Reject
        </Button>
      </div>
    </div>
  );
}
