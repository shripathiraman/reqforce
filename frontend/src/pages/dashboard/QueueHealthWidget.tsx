import { WidgetShell } from '@/components/ui/widget-shell';
import { EmptyState } from '@/components/ui/empty-state';
import { cn } from '@/utils/cn';
import { Cpu, AlertTriangle, Clock } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { Link } from 'react-router-dom';
import type { QueueHealth as QueueHealthType } from '@/types/dashboard.types';

interface QueueHealthWidgetProps {
  data: QueueHealthType | null | undefined;
  isLoading?: boolean;
  isError?: boolean;
  className?: string;
}

function StatusDot({ color }: { color: string }) {
  return <span className={cn('inline-block h-2 w-2 rounded-full', color)} />;
}

export function QueueHealthWidget({ data, isLoading, isError, className }: QueueHealthWidgetProps) {
  return (
    <WidgetShell
      title="Queue Health"
      icon={<Cpu className="h-4 w-4" />}
      isLoading={isLoading}
      isError={isError}
      errorMessage="Failed to load queue health"
      className={className}
      action={
        <Link to="/generation-queue" className="text-xs text-primary hover:underline">
          View All →
        </Link>
      }
    >
      {!data || (data.queued === 0 && data.processing === 0 && data.completed === 0 && data.failed === 0) ? (
        <EmptyState
          icon={<Cpu className="h-8 w-8" />}
          title="No jobs in pipeline"
          description="Generation jobs will appear here when tickets are processed."
        />
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <Link to="/generation-queue?status=queued" className="flex items-center gap-2 rounded-md border px-3 py-2 hover:bg-muted/50 transition-colors">
              <StatusDot color="bg-amber-500" />
              <div>
                <p className="text-lg font-bold">{data.queued}</p>
                <p className="text-[10px] text-muted-foreground">Queued</p>
              </div>
            </Link>
            <Link to="/generation-queue?status=processing" className="flex items-center gap-2 rounded-md border px-3 py-2 hover:bg-muted/50 transition-colors">
              <StatusDot color="bg-blue-500 animate-pulse" />
              <div>
                <p className="text-lg font-bold">{data.processing}</p>
                <p className="text-[10px] text-muted-foreground">Processing</p>
              </div>
            </Link>
            <Link to="/generation-queue?status=completed" className="flex items-center gap-2 rounded-md border px-3 py-2 hover:bg-muted/50 transition-colors">
              <StatusDot color="bg-emerald-500" />
              <div>
                <p className="text-lg font-bold">{data.completed}</p>
                <p className="text-[10px] text-muted-foreground">Completed</p>
              </div>
            </Link>
            <Link to="/generation-queue?status=failed" className="flex items-center gap-2 rounded-md border px-3 py-2 hover:bg-muted/50 transition-colors">
              <StatusDot color="bg-red-500" />
              <div>
                <p className="text-lg font-bold">{data.failed}</p>
                <p className="text-[10px] text-muted-foreground">Failed</p>
              </div>
            </Link>
          </div>

          {data.averageDurationSeconds > 0 && (
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Clock className="h-3 w-3" />
              <span>Avg. duration: {data.averageDurationSeconds.toFixed(1)}s</span>
            </div>
          )}

          {data.recentFailures.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide">Recent Failures</p>
              {data.recentFailures.slice(0, 3).map((f) => (
                <div key={f.id} className="flex items-start gap-2 rounded border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 px-2.5 py-1.5">
                  <AlertTriangle className="h-3 w-3 shrink-0 mt-0.5 text-red-500" />
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium truncate">{f.ticketId}</p>
                    <p className="text-[10px] text-muted-foreground truncate">{f.error || 'Unknown error'}</p>
                    <p className="text-[10px] text-muted-foreground">
                      {formatDistanceToNow(new Date(f.createdAt), { addSuffix: true })}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </WidgetShell>
  );
}
