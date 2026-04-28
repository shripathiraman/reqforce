import { useCallback, useMemo, useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import { format, formatDistanceToNow } from 'date-fns';
import { RotateCcw, Square, ExternalLink, Clock, Search, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { PageContainer } from '@/components/shared/PageContainer';
import { DataTable } from '@/components/shared/DataTable';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { ErrorBoundary } from '@/components/shared/ErrorBoundary';
import { EmptyState } from '@/components/shared/EmptyState';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import { FilterSelect } from '@/components/shared/FilterSelect';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { GenerationJobDrawer } from '@/components/generation/GenerationJobDrawer';
import { GenerationQueueStatsBar } from '@/components/generation/GenerationQueueStatsBar';
import type { GenerationJob, GenerationStatus } from '@/types/generation.types';
import {
  useGenerationQueue,
  useGenerationQueueStats,
  useCancelGenerationJob,
  useRetryGenerationJob,
} from '@/hooks/useGenerationQueue';
import { toast } from 'sonner';
import { getErrorMessage, getPaginatedItems } from '@/utils/http';
import { cn } from '@/utils/cn';

// ── Progress Bar with status-mapped variants ────────────────────────────
function ProgressBar({ value, status }: { value: number; status: GenerationStatus }) {
  const variants: Record<GenerationStatus, string> = {
    queued: 'bg-muted-foreground/40 animate-pulse',
    processing: 'bg-blue-500 animate-pulse',
    completed: 'bg-emerald-500',
    failed: 'bg-destructive bg-[length:1rem_1rem] bg-[linear-gradient(45deg,rgba(255,255,255,.15)_25%,transparent_25%,transparent_50%,rgba(255,255,255,.15)_50%,rgba(255,255,255,.15)_75%,transparent_75%,transparent)]',
    cancelled: 'bg-muted-foreground/30',
  };

  const displayValue = status === 'queued' || status === 'processing' ? Math.max(value, 15) : value;

  return (
    <div className="h-2 w-24 overflow-hidden rounded-full bg-muted">
      <div
        className={cn('h-full rounded-full transition-all duration-300', variants[status])}
        style={{ width: `${Math.min(displayValue, 100)}%` }}
      />
    </div>
  );
}

export function GenerationQueuePage() {
  const navigate = useNavigate();
  const [statusFilter, setStatusFilter] = useState<GenerationStatus | ''>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [selectedRows, setSelectedRows] = useState<GenerationJob[]>([]);

  // Build filters
  const filters = useMemo(() => {
    const f: Record<string, unknown> = {
      page,
      pageSize,
    };
    if (statusFilter) f.status = statusFilter;
    if (searchQuery.trim()) f.search = searchQuery.trim();
    return f;
  }, [statusFilter, searchQuery, page, pageSize]);

  const { data, isLoading, dataUpdatedAt } = useGenerationQueue(filters as any);
  const { data: stats, isLoading: statsLoading } = useGenerationQueueStats();
  const cancelJob = useCancelGenerationJob();
  const retryJob = useRetryGenerationJob();

  const jobs = useMemo(() => getPaginatedItems(data), [data]);
  const totalCount = data?.pagination?.total ?? data?.total ?? 0;
  const totalPages = data?.pagination?.totalPages ?? data?.pages ?? 1;

  const hasActiveJobs = useMemo(() => jobs.some(j => j.status === 'queued' || j.status === 'processing'), [jobs]);

  const lastUpdatedText = dataUpdatedAt
    ? formatDistanceToNow(new Date(dataUpdatedAt), { addSuffix: true })
    : null;

  // Bulk action helpers
  const selectedFailedIds = selectedRows.filter(r => r.status === 'failed').map(r => r.id);
  const selectedQueuedIds = selectedRows.filter(r => r.status === 'queued').map(r => r.id);

  const handleBulkRetry = useCallback(() => {
    selectedFailedIds.forEach(id =>
      retryJob.mutate(id, {
        onSuccess: () => toast.success('Job re-queued'),
        onError: (err: unknown) => toast.error(getErrorMessage(err, 'Failed to retry')),
      })
    );
    setSelectedRows([]);
  }, [selectedFailedIds, retryJob]);

  const handleBulkCancel = useCallback(() => {
    selectedQueuedIds.forEach(id =>
      cancelJob.mutate(id, {
        onSuccess: () => toast.success('Job cancelled'),
        onError: (err: unknown) => toast.error(getErrorMessage(err, 'Failed to cancel')),
      })
    );
    setSelectedRows([]);
  }, [selectedQueuedIds, cancelJob]);

  const handleNavigate = (direction: 'prev' | 'next') => {
    if (!selectedJobId || !jobs.length) return;
    const currentIndex = jobs.findIndex((j) => j.id === selectedJobId);
    if (direction === 'prev' && currentIndex > 0) {
      setSelectedJobId(jobs[currentIndex - 1].id);
    } else if (direction === 'next' && currentIndex < jobs.length - 1) {
      setSelectedJobId(jobs[currentIndex + 1].id);
    }
  };

  const currentIndex = jobs.findIndex((j) => j.id === selectedJobId);
  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex >= 0 && currentIndex < jobs.length - 1;

  const columns = useMemo<ColumnDef<GenerationJob, unknown>[]>(() => [
    {
      id: 'select',
      header: ({ table }) => (
        <Checkbox
          checked={table.getIsAllPageRowsSelected()}
          onCheckedChange={(v) => table.toggleAllPageRowsSelected(!!v)}
          aria-label="Select all"
        />
      ),
      cell: ({ row }) => (
        <Checkbox
          checked={row.getIsSelected()}
          onCheckedChange={(v) => row.toggleSelected(!!v)}
          aria-label="Select row"
          onClick={(e) => e.stopPropagation()}
        />
      ),
      size: 40,
      enableSorting: false,
    },
    {
      id: 'ticket',
      header: 'Ticket',
      size: 220,
      cell: ({ row }) => {
        const { ticketKey, ticketSummary } = row.original;
        if (!ticketKey) return <span className="text-muted-foreground">—</span>;
        return (
          <div className="flex items-center gap-2 min-w-0">
            <code className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-xs font-mono font-semibold">
              {ticketKey}
            </code>
            <span className="text-sm truncate">{ticketSummary || ''}</span>
          </div>
        );
      },
    },
    {
      accessorKey: 'status',
      header: 'Status',
      size: 140,
      cell: ({ row }) => {
        const { status, errorMessage } = row.original;
        return (
          <div>
            <StatusBadge status={status} />
            {status === 'failed' && errorMessage && (
              <p className="mt-0.5 text-[11px] text-muted-foreground truncate max-w-[120px]" title={errorMessage}>
                {errorMessage.length > 40 ? errorMessage.slice(0, 40) + '…' : errorMessage}
              </p>
            )}
          </div>
        );
      },
    },
    {
      id: 'progress',
      header: 'Progress',
      size: 130,
      cell: ({ row }) => <ProgressBar value={row.original.progress} status={row.original.status} />,
    },
    {
      accessorKey: 'testCasesGenerated',
      header: 'Test Cases',
      size: 100,
      cell: ({ getValue }) => (getValue() as number) || '—',
    },
    {
      accessorKey: 'estimatedCostEur',
      header: 'Cost (€)',
      size: 90,
      cell: ({ getValue }) => {
        const value = getValue() as number;
        return value ? `€${value.toFixed(4)}` : '—';
      },
    },
    {
      accessorKey: 'queuedAt',
      header: 'Queued At',
      size: 130,
      cell: ({ getValue }) => {
        const value = getValue() as string;
        if (!value) return '—';
        return (
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="cursor-default">{formatDistanceToNow(new Date(value), { addSuffix: true })}</span>
              </TooltipTrigger>
              <TooltipContent>
                <p className="text-xs">{format(new Date(value), 'yyyy-MM-dd HH:mm:ss')}</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        );
      },
    },
    {
      id: 'actions',
      header: 'Actions',
      size: 160,
      cell: ({ row }) => (
        <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
          {(row.original.status === 'queued' || row.original.status === 'processing') && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => cancelJob.mutate(row.original.id, {
                onSuccess: () => toast.success('Generation job cancelled'),
                onError: (error: unknown) => toast.error(getErrorMessage(error, 'Failed to cancel job')),
              })}
              disabled={cancelJob.isPending}
            >
              <Square className="mr-1 h-3.5 w-3.5" /> Cancel
            </Button>
          )}
          {row.original.status === 'failed' && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => retryJob.mutate(row.original.id, {
                onSuccess: () => toast.success('Generation job re-queued'),
                onError: (error: unknown) => toast.error(getErrorMessage(error, 'Failed to retry job')),
              })}
              disabled={retryJob.isPending}
            >
              <RotateCcw className="mr-1 h-3.5 w-3.5" /> Retry
            </Button>
          )}
          {row.original.status === 'completed' && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => navigate(`/test-cases${row.original.ticketKey ? `?ticketKey=${row.original.ticketKey}` : ''}`)}
            >
              <ExternalLink className="mr-1 h-3.5 w-3.5" /> View
            </Button>
          )}
        </div>
      ),
    },
  ], [cancelJob, retryJob, navigate]);

  return (
    <PageContainer title="Generation Queue" description="Monitor test case generation jobs.">
      <ErrorBoundary>
        <div className="space-y-4">
          {/* Stats Bar */}
          <GenerationQueueStatsBar stats={stats} isLoading={statsLoading} />

          {/* Filters Row */}
          <div className="flex items-center gap-3 flex-wrap">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search by ticket key or summary…"
                className="pl-9 h-9 w-64"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
              />
              {searchQuery && (
                <button
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  onClick={() => {
                    setSearchQuery('');
                    setPage(1);
                  }}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <FilterSelect
              value={statusFilter}
              onValueChange={(val) => {
                setStatusFilter(val as GenerationStatus | '');
                setPage(1);
              }}
              placeholder="All Statuses"
              options={[
                { value: '', label: 'All Statuses' },
                { value: 'queued', label: 'Queued' },
                { value: 'processing', label: 'Processing' },
                { value: 'completed', label: 'Completed' },
                { value: 'failed', label: 'Failed' },
                { value: 'cancelled', label: 'Cancelled' },
              ]}
            />
            {lastUpdatedText && hasActiveJobs && (
              <span className="text-xs text-muted-foreground ml-auto">
                Last updated {lastUpdatedText}
              </span>
            )}
          </div>

          {/* Bulk Actions Bar */}
          {selectedRows.length > 0 && (
            <div className="flex items-center gap-2 rounded-md border bg-muted/50 px-4 py-2">
              <span className="text-sm font-medium">{selectedRows.length} selected</span>
              {selectedFailedIds.length > 0 && (
                <Button size="sm" variant="outline" onClick={handleBulkRetry}>
                  <RotateCcw className="mr-1 h-3.5 w-3.5" /> Retry Selected ({selectedFailedIds.length})
                </Button>
              )}
              {selectedQueuedIds.length > 0 && (
                <Button size="sm" variant="outline" onClick={handleBulkCancel}>
                  <Square className="mr-1 h-3.5 w-3.5" /> Cancel Selected ({selectedQueuedIds.length})
                </Button>
              )}
              <Button size="sm" variant="ghost" onClick={() => setSelectedRows([])}>
                Clear Selection
              </Button>
            </div>
          )}

          {/* Table */}
          {!isLoading && jobs.length === 0 ? (
            <EmptyState
              icon={Clock}
              title="No generation jobs yet"
              description="Head to Jira Tickets and click Generate to start."
              action={
                <Button variant="outline" onClick={() => navigate('/jira-tickets')}>
                  Go to Jira Tickets
                </Button>
              }
            />
          ) : (
            <DataTable
              columns={columns}
              data={jobs}
              isLoading={isLoading}
              onRowClick={(row) => setSelectedJobId(row.id)}
              enableRowSelection
              onSelectionChange={setSelectedRows}
              manualPagination
              currentPage={page}
              pageSize={pageSize}
              totalCount={totalCount}
              totalPages={totalPages}
              onPageChange={setPage}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setPage(1);
              }}
            />
          )}
        </div>

        {/* Job Detail Drawer */}
        <GenerationJobDrawer
          jobId={selectedJobId}
          onClose={() => setSelectedJobId(null)}
          onNavigate={handleNavigate}
          hasPrev={hasPrev}
          hasNext={hasNext}
          onRetry={(id) => {
            retryJob.mutate(id, {
              onSuccess: () => { toast.success('Job re-queued'); setSelectedJobId(null); },
              onError: (err: unknown) => toast.error(getErrorMessage(err, 'Failed to retry')),
            });
          }}
          onCancel={(id) => {
            cancelJob.mutate(id, {
              onSuccess: () => { toast.success('Job cancelled'); setSelectedJobId(null); },
              onError: (err: unknown) => toast.error(getErrorMessage(err, 'Failed to cancel')),
            });
          }}
        />
      </ErrorBoundary>
    </PageContainer>
  );
}
