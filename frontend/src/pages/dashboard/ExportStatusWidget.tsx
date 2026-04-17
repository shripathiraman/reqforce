import { WidgetShell } from '@/components/ui/widget-shell';
import { EmptyState } from '@/components/ui/empty-state';
import { cn } from '@/utils/cn';
import { FileDown, CheckCircle2, XCircle, Loader2, Clock } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { Link } from 'react-router-dom';
import type { ExportStatusData } from '@/types/dashboard.types';

const statusIcons: Record<string, typeof CheckCircle2> = {
  completed: CheckCircle2,
  failed: XCircle,
  processing: Loader2,
  queued: Clock,
};

const statusStyles: Record<string, string> = {
  completed: 'text-emerald-500',
  failed: 'text-red-500',
  processing: 'text-blue-500 animate-spin',
  queued: 'text-amber-500',
};

const formatBadge: Record<string, string> = {
  csv: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400',
  excel: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400',
  pdf: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400',
};

interface ExportStatusWidgetProps {
  data: ExportStatusData | null | undefined;
  isLoading?: boolean;
  isError?: boolean;
}

export function ExportStatusWidget({ data, isLoading, isError }: ExportStatusWidgetProps) {
  return (
    <WidgetShell
      title="Export Status"
      icon={<FileDown className="h-4 w-4" />}
      isLoading={isLoading}
      isError={isError}
      errorMessage="Failed to load export status"
      action={
        <Link to="/exports" className="text-xs text-primary hover:underline">
          View All →
        </Link>
      }
    >
      {!data || data.recent.length === 0 ? (
        <EmptyState
          icon={<FileDown className="h-8 w-8" />}
          title="No exports yet"
          description="Export test cases to CSV, Excel, or PDF from the Test Cases page."
        />
      ) : (
        <div className="space-y-3">
          <div className="flex gap-3 text-xs">
            <div className="flex items-center gap-1">
              <CheckCircle2 className="h-3 w-3 text-emerald-500" />
              <span>{data.totals.completed} completed</span>
            </div>
            {data.totals.failed > 0 && (
              <div className="flex items-center gap-1">
                <XCircle className="h-3 w-3 text-red-500" />
                <span>{data.totals.failed} failed</span>
              </div>
            )}
            {(data.totals.queued + data.totals.processing) > 0 && (
              <div className="flex items-center gap-1">
                <Loader2 className="h-3 w-3 text-blue-500" />
                <span>{data.totals.queued + data.totals.processing} in progress</span>
              </div>
            )}
          </div>

          <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
            {data.recent.slice(0, 6).map((job) => {
              const StatusIcon = statusIcons[job.status] || Clock;
              return (
                <div key={job.id} className="flex items-center gap-2.5 rounded border px-2.5 py-2">
                  <StatusIcon className={cn('h-3.5 w-3.5 shrink-0', statusStyles[job.status] || '')} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className={cn(
                        'inline-flex items-center rounded px-1.5 py-0 text-[10px] font-medium uppercase',
                        formatBadge[job.format] || 'bg-muted text-muted-foreground'
                      )}>
                        {job.format}
                      </span>
                      <span className="text-xs truncate">
                        {job.fileName || `${job.testCaseCount} test cases`}
                      </span>
                    </div>
                    {job.errorMessage && (
                      <p className="text-[10px] text-red-500 truncate">{job.errorMessage}</p>
                    )}
                    <p className="text-[10px] text-muted-foreground">
                      {formatDistanceToNow(new Date(job.createdAt), { addSuffix: true })}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </WidgetShell>
  );
}
