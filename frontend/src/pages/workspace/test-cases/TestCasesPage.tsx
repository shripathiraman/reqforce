import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { ColumnDef } from '@tanstack/react-table';
import { formatDistanceToNow } from 'date-fns';
import { PageContainer } from '@/components/shared/PageContainer';
import { DataTable } from '@/components/shared/DataTable';
import { SearchInput } from '@/components/shared/SearchInput';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { PriorityBadge } from '@/components/shared/PriorityBadge';
import { TypeBadge } from '@/components/shared/TypeBadge';
import { EmptyState } from '@/components/shared/EmptyState';
import { FilterSelect } from '@/components/shared/FilterSelect';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { TestCaseDrawer } from '@/components/test-cases/TestCaseDrawer';
import { useTestCases } from '@/hooks/useTestCases';
import { useLatestEvaluationResult, useTriggerEvaluation } from '@/hooks/useEvaluation';
import {
  useApproveTestCase,
  useRejectTestCase,
  useRegenerateTestCase,
} from '@/hooks/useTestCaseMutations';
import { toast } from 'sonner';
import { ClipboardList, CheckCircle, XCircle, Loader2 } from 'lucide-react';
import type { TestCase, TestCaseFilters, TestCasePriority, TestCaseStatus, TestCaseType } from '@/types/test-case.types';
import { getErrorMessage, getPaginatedItems } from '@/utils/http';
import { useFeatureFlag } from '@/providers/FeatureFlagsProvider';
import { cn } from '@/utils/cn';

function QualityScoreBadge({ testCaseId }: { testCaseId: string }) {
  const { data } = useLatestEvaluationResult(testCaseId, !!testCaseId);
  if (!data) return <span className="text-xs text-muted-foreground">—</span>;
  const pct = Math.round(data.overallScore * 100);
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold',
        pct >= 80 ? 'bg-emerald-100 text-emerald-700' :
        pct >= 50 ? 'bg-amber-100 text-amber-700' :
        'bg-rose-100 text-rose-700',
      )}
    >
      {pct}%
    </span>
  );
}

const columns: ColumnDef<TestCase, unknown>[] = [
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
        onClick={(e) => e.stopPropagation()}
        aria-label="Select row"
      />
    ),
    size: 40,
    enableSorting: false,
  },
  { accessorKey: 'testCaseId', header: 'TC ID', size: 100, cell: ({ getValue }) => <span className="font-mono text-[10px] font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200">TC-{String(getValue() ?? '')}</span> },
  { accessorKey: 'title', header: 'Title', size: 280 },
  { accessorKey: 'module', header: 'Module', size: 120 },
  {
    accessorKey: 'type',
    header: 'Type',
    size: 110,
    cell: ({ getValue }) => <TypeBadge type={getValue() as TestCaseType} />,
  },
  {
    accessorKey: 'priority',
    header: 'Priority',
    size: 100,
    cell: ({ getValue }) => <PriorityBadge priority={getValue() as TestCasePriority} />,
  },
  {
    accessorKey: 'status',
    header: 'Status',
    size: 130,
    cell: ({ getValue }) => <StatusBadge status={getValue() as string} />,
  },
  { accessorKey: 'traceabilityLink', header: 'Ticket', size: 120 },
  {
    id: 'qualityScore',
    header: 'Quality',
    size: 90,
    cell: ({ row }) => <QualityScoreBadge testCaseId={row.original.id} />,
  },
  {
    accessorKey: 'createdAt',
    header: 'Generated',
    size: 120,
    cell: ({ getValue }) => {
      const val = getValue() as string;
      return val ? formatDistanceToNow(new Date(val), { addSuffix: true }) : '—';
    },
  },
];

interface BulkRejectDialogProps {
  open: boolean;
  count: number;
  isLoading: boolean;
  onConfirm: (reason: string) => void;
  onCancel: () => void;
}

function BulkRejectDialog({ open, count, isLoading, onConfirm, onCancel }: BulkRejectDialogProps) {
  const [reason, setReason] = useState('');
  const handleConfirm = () => {
    if (!reason.trim()) return;
    onConfirm(reason.trim());
    setReason('');
  };
  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onCancel(); }}>
      <DialogContent className="sm:max-w-[420px]">
        <DialogHeader>
          <DialogTitle>Reject {count} test case{count !== 1 ? 's' : ''}</DialogTitle>
          <DialogDescription>Provide a reason that will be attached to all selected test cases.</DialogDescription>
        </DialogHeader>
        <Input
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Why are these being rejected?"
          autoFocus
          onKeyDown={(e) => { if (e.key === 'Enter' && reason.trim()) handleConfirm(); }}
        />
        <DialogFooter>
          <Button variant="outline" onClick={onCancel} disabled={isLoading}>Cancel</Button>
          <Button variant="destructive" onClick={handleConfirm} disabled={!reason.trim() || isLoading}>
            {isLoading && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
            Confirm Rejection
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function TestCasesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [filters, setFilters] = useState<TestCaseFilters>({ page: 1, pageSize: 10 });
  const bulkOpsEnabled = useFeatureFlag('bulk_operations');

  const [selectedId, setSelectedId] = useState<string | null>(searchParams.get('tc'));
  const [selectedRows, setSelectedRows] = useState<TestCase[]>([]);
  const [bulkMetricSet, setBulkMetricSet] = useState<'lite' | 'full'>('lite');
  const [showBulkRejectDialog, setShowBulkRejectDialog] = useState(false);

  useEffect(() => {
    const id = searchParams.get('tc');
    if (id !== selectedId) {
      setSelectedId(id);
    }
  }, [searchParams]);

  const { data, isLoading } = useTestCases(filters);
  const approveMutation = useApproveTestCase();
  const rejectMutation = useRejectTestCase();
  const regenerateMutation = useRegenerateTestCase();
  const triggerEvaluationMutation = useTriggerEvaluation();

  const testCases = getPaginatedItems(data);
  const totalCount = data?.pagination?.total ?? data?.total ?? testCases.length;
  const totalPages = data?.pagination?.totalPages
    ?? data?.pages
    ?? Math.max(1, Math.ceil(totalCount / Math.max(filters.pageSize ?? 10, 1)));

  const isMutating = approveMutation.isPending || rejectMutation.isPending || regenerateMutation.isPending;

  const handleSearch = (search: string) => {
    setFilters((prev) => ({ ...prev, search, page: 1 }));
    setSelectedRows([]);
  };

  const handleSelectRow = (id: string | null) => {
    setSelectedId(id);
    if (id) {
      setSearchParams((prev) => { prev.set('tc', id); return prev; }, { replace: true });
    } else {
      setSearchParams((prev) => { prev.delete('tc'); return prev; }, { replace: true });
    }
  };

  const handleNavigate = (direction: 'prev' | 'next') => {
    if (!selectedId || !testCases.length) return;
    const currentIndex = testCases.findIndex((tc) => tc.id === selectedId);
    if (direction === 'prev' && currentIndex > 0) {
      handleSelectRow(testCases[currentIndex - 1].id);
    } else if (direction === 'next' && currentIndex < testCases.length - 1) {
      handleSelectRow(testCases[currentIndex + 1].id);
    }
  };

  const currentIndex = testCases.findIndex((tc) => tc.id === selectedId);
  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex >= 0 && currentIndex < testCases.length - 1;

  const handleBulkApprove = () => {
    selectedRows.forEach((tc) => {
      approveMutation.mutate(tc.id, {
        onError: (err) => toast.error(getErrorMessage(err, 'Failed to approve test case')),
      });
    });
    toast.success(`${selectedRows.length} test case${selectedRows.length !== 1 ? 's' : ''} approved`);
    setSelectedRows([]);
  };

  const handleBulkRejectConfirm = (reason: string) => {
    selectedRows.forEach((tc) => {
      rejectMutation.mutate(
        { id: tc.id, reason },
        {
          onError: (err) => toast.error(getErrorMessage(err, 'Failed to reject test case')),
        },
      );
    });
    toast.success(`${selectedRows.length} test case${selectedRows.length !== 1 ? 's' : ''} rejected`);
    setSelectedRows([]);
    setShowBulkRejectDialog(false);
  };

  const handleBulkRegenerate = () => {
    selectedRows.forEach((tc) => {
      regenerateMutation.mutate(tc.id, {
        onError: (err) => toast.error(getErrorMessage(err, 'Failed to regenerate test case')),
      });
    });
    toast.success(`${selectedRows.length} test case${selectedRows.length !== 1 ? 's' : ''} queued for regeneration`);
    setSelectedRows([]);
  };

  const handleBulkEvaluate = () => {
    if (selectedRows.length === 0) return;
    triggerEvaluationMutation.mutate(
      {
        testCaseIds: selectedRows.map((tc) => tc.id),
        metricSet: bulkMetricSet,
        priority: 'normal',
      },
      {
        onSuccess: (response) => {
          toast.success(`Evaluation run ${response.runId.slice(0, 8)} queued`);
          setSelectedRows([]);
        },
        onError: (err) => toast.error(getErrorMessage(err, 'Failed to queue evaluation')),
      },
    );
  };

  return (
    <PageContainer title="Test Cases" description="Review, approve, and manage generated test cases.">
      <div className="space-y-4">
        {/* Bulk Action Bar */}
        {bulkOpsEnabled && selectedRows.length > 0 && (
          <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-card px-4 py-3 shadow-sm">
            <span className="text-sm font-medium text-foreground">
              {selectedRows.length} item{selectedRows.length !== 1 ? 's' : ''} selected
            </span>
            <div className="flex flex-wrap gap-2 ml-auto items-center">
              {/* Metric set toggle */}
              <div className="flex rounded-md border bg-muted p-0.5">
                <button
                  onClick={() => setBulkMetricSet('lite')}
                  className={cn(
                    'px-2 py-1 text-[10px] font-bold uppercase tracking-wider rounded transition-all',
                    bulkMetricSet === 'lite'
                      ? 'bg-background text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  Lite
                </button>
                <button
                  onClick={() => setBulkMetricSet('full')}
                  className={cn(
                    'px-2 py-1 text-[10px] font-bold uppercase tracking-wider rounded transition-all',
                    bulkMetricSet === 'full'
                      ? 'bg-background text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  Full
                </button>
              </div>
              <Button
                size="sm"
                variant="secondary"
                disabled={isMutating || triggerEvaluationMutation.isPending}
                onClick={handleBulkEvaluate}
              >
                <ClipboardList className="mr-1.5 h-4 w-4" /> Evaluate ({selectedRows.length})
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={isMutating}
                onClick={handleBulkRegenerate}
              >
                <ClipboardList className="mr-1.5 h-4 w-4" /> Regenerate ({selectedRows.length})
              </Button>
              <Button
                size="sm"
                variant="default"
                disabled={isMutating}
                onClick={handleBulkApprove}
              >
                <CheckCircle className="mr-1.5 h-4 w-4" /> Approve ({selectedRows.length})
              </Button>
              <Button
                size="sm"
                variant="destructive"
                disabled={isMutating}
                onClick={() => setShowBulkRejectDialog(true)}
              >
                <XCircle className="mr-1.5 h-4 w-4" /> Reject ({selectedRows.length})
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={isMutating}
                onClick={() => setSelectedRows([])}
              >
                Clear
              </Button>
            </div>
          </div>
        )}

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-3">
          <SearchInput
            placeholder="Search test cases..."
            onSearch={handleSearch}
            className="max-w-sm"
          />
          <FilterSelect
            value={filters.type ?? ''}
            onValueChange={(val) => setFilters((p) => ({
              ...p,
              type: (val || undefined) as TestCaseType | undefined,
              page: 1,
            }))}
            placeholder="All Types"
            options={[
              { value: '', label: 'All Types' },
              { value: 'positive', label: 'Positive' },
              { value: 'negative', label: 'Negative' },
              { value: 'boundary', label: 'Boundary' },
              { value: 'edge_case', label: 'Edge Case' },
            ]}
          />
          <FilterSelect
            value={filters.status ?? ''}
            onValueChange={(val) => setFilters((p) => ({
              ...p,
              status: (val || undefined) as TestCaseStatus | undefined,
              page: 1,
            }))}
            placeholder="All Statuses"
            options={[
              { value: '', label: 'All Statuses' },
              { value: 'pending_review', label: 'Pending Review' },
              { value: 'approved', label: 'Approved' },
              { value: 'rejected', label: 'Rejected' },
            ]}
          />
          <FilterSelect
            value={filters.priority ?? ''}
            onValueChange={(val) => setFilters((p) => ({
              ...p,
              priority: (val || undefined) as TestCasePriority | undefined,
              page: 1,
            }))}
            placeholder="All Priorities"
            options={[
              { value: '', label: 'All Priorities' },
              { value: 'high', label: 'High' },
              { value: 'medium', label: 'Medium' },
              { value: 'low', label: 'Low' },
            ]}
          />
        </div>

        {/* Table */}
        {!isLoading && testCases.length === 0 ? (
          <EmptyState
            icon={ClipboardList}
            title="No test cases yet"
            description="Generate test cases from Jira tickets to see them here."
          />
        ) : (
          <DataTable
            columns={columns}
            data={testCases}
            isLoading={isLoading}
            enableRowSelection
            onSelectionChange={setSelectedRows}
            manualPagination
            currentPage={filters.page ?? 1}
            pageSize={filters.pageSize ?? 10}
            totalCount={totalCount}
            totalPages={totalPages}
            selectionTotalCount={totalCount}
            onPageChange={(page) => {
              setFilters((prev) => ({ ...prev, page }));
              setSelectedRows([]);
            }}
            onPageSizeChange={(size) => {
              setFilters((prev) => ({ ...prev, pageSize: Math.min(100, Math.max(1, size)), page: 1 }));
              setSelectedRows([]);
            }}
            onRowClick={(row: TestCase) => {
              handleSelectRow(row.id === selectedId ? null : row.id);
            }}
          />
        )}
      </div>

      {/* Test Case Detail Drawer */}
      <TestCaseDrawer
        testCaseId={selectedId}
        onClose={() => handleSelectRow(null)}
        onNavigate={handleNavigate}
        hasPrev={hasPrev}
        hasNext={hasNext}
      />

      {/* Bulk Reject Dialog */}
      <BulkRejectDialog
        open={showBulkRejectDialog}
        count={selectedRows.length}
        isLoading={rejectMutation.isPending}
        onConfirm={handleBulkRejectConfirm}
        onCancel={() => setShowBulkRejectDialog(false)}
      />
    </PageContainer>
  );
}
