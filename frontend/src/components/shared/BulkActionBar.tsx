/**
 * Bulk Action Bar — Actions for multiple selected items
 */

import { Button } from '@/components/ui/button';
import { CheckCircle, XCircle, RotateCcw } from 'lucide-react';

interface BulkActionBarProps {
  selectedCount: number;
  isMutating: boolean;
  onBulkApprove: () => void;
  onBulkReject: () => void;
  onBulkRegenerate: () => void;
}

export function BulkActionBar({
  selectedCount,
  isMutating,
  onBulkApprove,
  onBulkReject,
  onBulkRegenerate,
}: BulkActionBarProps) {
  if (selectedCount === 0) return null;

  return (
    <div className="flex items-center gap-3 rounded-lg border border-blue-200 bg-blue-50 p-4 dark:border-blue-900 dark:bg-blue-950">
      <span className="text-sm font-medium text-foreground">{selectedCount} item{selectedCount !== 1 ? 's' : ''} selected</span>
      <div className="flex gap-2 ml-auto">
        <Button
          size="sm"
          className="bg-emerald-600 hover:bg-emerald-700"
          disabled={isMutating}
          onClick={onBulkApprove}
        >
          <CheckCircle className="mr-1.5 h-4 w-4" /> Approve All
        </Button>
        <Button
          size="sm"
          variant="destructive"
          disabled={isMutating}
          onClick={onBulkReject}
        >
          <XCircle className="mr-1.5 h-4 w-4" /> Reject All
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={isMutating}
          onClick={onBulkRegenerate}
        >
          <RotateCcw className="mr-1.5 h-4 w-4" /> Regenerate All
        </Button>
      </div>
    </div>
  );
}
