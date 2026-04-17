/**
 * Approval Buttons — Approve, Reject, Regenerate actions
 */

import { Button } from '@/components/ui/button';
import { CheckCircle, XCircle, RotateCcw } from 'lucide-react';

interface ApprovalButtonsProps {
  testCaseId: string;
  status: string;
  isMutating: boolean;
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
  onRegenerate: (id: string) => void;
}

export function ApprovalButtons({
  testCaseId,
  status,
  isMutating,
  onApprove,
  onReject,
  onRegenerate,
}: ApprovalButtonsProps) {
  return (
    <div className="flex gap-2 pt-2">
      <Button
        size="sm"
        className="bg-emerald-600 hover:bg-emerald-700"
        disabled={isMutating || status !== 'pending_review'}
        onClick={() => onApprove(testCaseId)}
      >
        <CheckCircle className="mr-1.5 h-4 w-4" /> Approve
      </Button>
      <Button
        size="sm"
        variant="destructive"
        disabled={isMutating || status !== 'pending_review'}
        onClick={() => onReject(testCaseId)}
      >
        <XCircle className="mr-1.5 h-4 w-4" /> Reject
      </Button>
      <Button size="sm" variant="outline" disabled={isMutating} onClick={() => onRegenerate(testCaseId)}>
        <RotateCcw className="mr-1.5 h-4 w-4" /> Regenerate
      </Button>
    </div>
  );
}
