/**
 * Jira Bulk Action Bar — Contextual actions for selected tickets
 */

import { Button } from '@/components/ui/button';
import { Play, RefreshCw, X } from 'lucide-react';

interface JiraBulkActionBarProps {
  selectedCount: number;
  isMutating: boolean;
  onGenerate: () => void;
  onResync: () => void;
  onClearSelection: () => void;
}

export function JiraBulkActionBar({
  selectedCount,
  isMutating,
  onGenerate,
  onResync,
  onClearSelection,
}: JiraBulkActionBarProps) {
  if (selectedCount === 0) return null;

  return (
    <div className="fixed bottom-4 left-1/2 z-50 w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 animate-in slide-in-from-bottom-4 fade-in duration-200">
      <div className="flex flex-col gap-3 rounded-lg border border-blue-200 bg-blue-50 p-4 shadow-lg dark:border-blue-900 dark:bg-blue-950 sm:flex-row sm:items-center">
        <span className="text-sm font-medium text-foreground">
          {selectedCount} ticket{selectedCount !== 1 ? 's' : ''} selected
        </span>
        <div className="flex flex-wrap gap-2 sm:ml-auto">
          <Button
            size="sm"
            disabled={isMutating}
            onClick={onGenerate}
          >
            <Play className="mr-1.5 h-4 w-4" />
            Generate Test Cases
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={isMutating}
            onClick={onResync}
          >
            <RefreshCw className="mr-1.5 h-4 w-4" />
            Re-sync Selected
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={onClearSelection}
          >
            <X className="mr-1.5 h-4 w-4" />
            Clear
          </Button>
        </div>
      </div>
    </div>
  );
}
