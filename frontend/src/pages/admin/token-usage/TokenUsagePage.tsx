import { useState, useMemo } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import { useTokenUsageList, useTokenUsageSummary } from '@/hooks/useTokenUsage';
import { PageContainer } from '@/components/shared/PageContainer';
import { ErrorBoundary } from '@/components/shared/ErrorBoundary';
import { DataTable } from '@/components/shared/DataTable';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { AlertCircle } from 'lucide-react';
import { TokenUsageLayout } from '@/components/admin/token-usage/TokenUsageLayout';
import { PageHeader } from '@/components/admin/token-usage/PageHeader';
import { SummaryCards } from '@/components/admin/token-usage/SummaryCards';
import { ChartsSection } from '@/components/admin/token-usage/ChartsSection';
import { FilterBar } from '@/components/admin/token-usage/FilterBar';
import { DetailPanel } from '@/components/admin/token-usage/DetailPanel';
import { UIStates } from '@/components/admin/token-usage/UIStates';
import type { TokenUsageDto } from '@/types/token-usage.types';
import { formatActionType } from '@/utils/action-type';

const STATUS_COLORS: Record<string, string> = {
  success: 'bg-green-100 dark:bg-green-900 text-green-800 dark:text-green-300',
  failed: 'bg-red-100 dark:bg-red-900 text-red-800 dark:text-red-300',
  timeout: 'bg-orange-100 dark:bg-orange-900 text-orange-800 dark:text-orange-300',
};

function formatDate(date: Date | string) {
  return new Date(date).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}


const TOKEN_USAGE_COLUMNS: ColumnDef<TokenUsageDto>[] = [
  {
    accessorKey: 'createdAt',
    header: 'Date',
    cell: ({ row }) => <span className="text-sm">{formatDate(row.original.createdAt)}</span>,
  },
  {
    accessorKey: 'userName',
    header: 'User',
    cell: ({ row }) => <span className="text-sm">{row.original.userName || 'Unknown'}</span>,
  },
  {
    accessorKey: 'provider',
    header: 'Provider',
    cell: ({ row }) => <span className="text-sm">{row.original.provider.toUpperCase()}</span>,
  },
  {
    accessorKey: 'model',
    header: 'Model',
    cell: ({ row }) => <span className="font-mono text-xs">{row.original.model}</span>,
  },
  {
    accessorKey: 'actionType',
    header: 'Action Type',
    cell: ({ row }) => <span className="text-sm">{formatActionType(row.original.actionType)}</span>,
  },
  {
    id: 'tokens',
    header: 'Tokens',
    enableSorting: false,
    cell: ({ row }) => (
      <span className="text-sm tabular-nums">
        {(row.original.inputTokens + row.original.outputTokens).toLocaleString()}
      </span>
    ),
  },
  {
    accessorKey: 'cachedInputTokens',
    header: 'Saved (Cache)',
    cell: ({ row }) => (
      <span className="text-sm tabular-nums text-green-600 dark:text-green-400 font-medium">
        {row.original.cachedInputTokens > 0 ? `+${row.original.cachedInputTokens.toLocaleString()}` : '-'}
      </span>
    ),
  },
  {
    accessorKey: 'isCached',
    header: 'Cache Hit',
    cell: ({ row }) => (
      <Badge variant={row.original.isCached ? "default" : "outline"} className={row.original.isCached ? "bg-blue-100 text-blue-800 border-blue-200" : "opacity-50"}>
        {row.original.isCached ? 'HIT' : 'MISS'}
      </Badge>
    ),
  },
  {
    accessorKey: 'costEuro',
    header: 'Cost',
    cell: ({ row }) => <span className="text-sm tabular-nums">€{row.original.costEuro.toFixed(4)}</span>,
  },
  {
    accessorKey: 'latencyMs',
    header: 'Latency',
    cell: ({ row }) => <span className="text-sm tabular-nums">{row.original.latencyMs}ms</span>,
  },
  {
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) => (
      <Badge className={STATUS_COLORS[row.original.status] || ''}>
        {row.original.status}
      </Badge>
    ),
  },
];

export function TokenUsagePage() {
  const [filters, setFilters] = useState({
    page: 1,
    limit: 10,
    startDate: undefined as string | undefined,
    endDate: undefined as string | undefined,
    provider: undefined as string | undefined,
    actionType: undefined as string | undefined,
    status: undefined as string | undefined,
  });

  const [selectedRecord, setSelectedRecord] = useState<TokenUsageDto | null>(null);
  const [detailPanelOpen, setDetailPanelOpen] = useState(false);

  const columns = useMemo(() => TOKEN_USAGE_COLUMNS, []);

  const listQuery = useTokenUsageList({
    page: filters.page,
    limit: filters.limit,
    startDate: filters.startDate,
    endDate: filters.endDate,
    provider: filters.provider,
    actionType: filters.actionType,
    status: filters.status,
  });

  const summaryQuery = useTokenUsageSummary({
    startDate: filters.startDate,
    endDate: filters.endDate,
  });

  const isSummaryLoading = summaryQuery.isPending;
  const isListLoading = listQuery.isPending;
  const listError = listQuery.isError;
  const summaryError = summaryQuery.isError;
  const isRefreshing = listQuery.isFetching || summaryQuery.isFetching;
  const error = listError || summaryError;
  const handleRefresh = () => {
    listQuery.refetch();
    summaryQuery.refetch();
  };

  const records = listQuery.data?.data || [];
  const handleNavigate = (direction: 'prev' | 'next') => {
    if (!selectedRecord || !records.length) return;
    const currentIndex = records.findIndex((r) => r.id === selectedRecord.id);
    if (direction === 'prev' && currentIndex > 0) {
      setSelectedRecord(records[currentIndex - 1]);
    } else if (direction === 'next' && currentIndex < records.length - 1) {
      setSelectedRecord(records[currentIndex + 1]);
    }
  };

  const currentIndex = records.findIndex((r) => r.id === selectedRecord?.id);
  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex >= 0 && currentIndex < records.length - 1;

  return (
    <PageContainer title="Token Usage Analytics" description="Monitor LLM API costs and usage." showHeader={false}>
      <ErrorBoundary>
        <TokenUsageLayout>
          <PageHeader onRefresh={handleRefresh} isRefreshing={isRefreshing} />

          {error && (
            <Card className="border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-900/20 mb-6">
              <CardContent className="pt-6">
                <div className="flex gap-3">
                  <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-medium text-red-800 dark:text-red-200">Error</p>
                    <p className="text-sm text-red-700 dark:text-red-300">
                      Failed to load token usage data. Please try again later.
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {isSummaryLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
              {[1, 2, 3, 4].map((i) => (
                <Card key={i}>
                  <CardContent className="pt-6">
                    <Skeleton className="h-12 w-24 mb-2" />
                    <Skeleton className="h-4 w-32" />
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <SummaryCards summary={summaryQuery.data} isLoading={isSummaryLoading} />
          )}

          <ChartsSection summary={summaryQuery.data} isLoading={isSummaryLoading} />

          <FilterBar
            currentFilters={filters}
            onFilterChange={(newFilters) => setFilters(newFilters)}
          />

          {isListLoading ? (
            <UIStates state="skeleton" />
          ) : listQuery.data?.data && listQuery.data.data.length === 0 ? (
            <UIStates state="empty" />
          ) : (
            <DataTable
              columns={columns}
              data={listQuery.data?.data || []}
              isLoading={isListLoading}
              manualPagination
              currentPage={filters.page}
              totalPages={Math.ceil((listQuery.data?.pagination.total || 0) / filters.limit)}
              totalCount={listQuery.data?.pagination.total || 0}
              pageSize={filters.limit}
              onPageChange={(page) => setFilters({ ...filters, page })}
              onPageSizeChange={(limit) => setFilters({ ...filters, limit, page: 1 })}
              onRowClick={(record) => {
                setSelectedRecord(record);
                setDetailPanelOpen(true);
              }}
            />
          )}

          <DetailPanel
            record={selectedRecord}
            isOpen={detailPanelOpen}
            onClose={() => setDetailPanelOpen(false)}
            onNavigate={handleNavigate}
            hasPrev={hasPrev}
            hasNext={hasNext}
          />
        </TokenUsageLayout>
      </ErrorBoundary>
    </PageContainer>
  );
}
