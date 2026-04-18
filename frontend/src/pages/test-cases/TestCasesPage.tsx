import { useState, useMemo } from 'react';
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
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { TestCaseDrawer } from '@/components/test-cases/TestCaseDrawer';
import { useTestCases } from '@/hooks/useTestCases';
import {
  useApproveTestCase,
  useRejectTestCase,
  useRegenerateTestCase,
} from '@/hooks/useTestCaseMutations';
import { toast } from 'sonner';
import { ClipboardList, CheckCircle, XCircle } from 'lucide-react';
import type { TestCase, TestCaseFilters, TestCasePriority, TestCaseStatus, TestCaseType } from '@/types/test-case.types';
import { getErrorMessage, getPaginatedItems } from '@/utils/http';
import { useFeatureFlag } from '@/providers/FeatureFlagsProvider';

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
  { accessorKey: 'testCaseId', header: 'TC ID', size: 120, cell: ({ getValue }) => <span className="font-mono text-xs">{getValue() as string}</span> },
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
    accessorKey: 'createdAt',
    header: 'Generated',
    size: 120,
    cell: ({ getValue }) => {
      const val = getValue() as string;
      return val ? formatDistanceToNow(new Date(val), { addSuffix: true }) : '—';
    },
  },
];

export function TestCasesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [filters, setFilters] = useState<TestCaseFilters>({ page: 1, pageSize: 10 });
  const [selectedId, setSelectedId] = useState<string | null>(searchParams.get('tc'));
  const [selectedRows, setSelectedRows] = useState<TestCase[]>([]);

  const { data, isLoading } = useTestCases(filters);
  const approveMutation = useApproveTestCase();
  const rejectMutation = useRejectTestCase();
  const regenerateMutation = useRegenerateTestCase();

  const testCases = getPaginatedItems(data);
  const totalCount = data?.pagination?.total ?? data?.total ?? testCases.length;
  const totalPages = data?.pagination?.totalPages
    ?? data?.pages
    ?? Math.max(1, Math.ceil(totalCount / Math.max(filters.pageSize ?? 10, 1)));

  const isMutating = approveMutation.isPending || rejectMutation.isPending || regenerateMutation.isPending;

  const bulkOpsEnabled = useFeatureFlag('bulk_operations');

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

  const handleBulkApprove = () => {
    selectedRows.forEach((tc) => {
      approveMutation.mutate(tc.id, {
        onError: (err) => toast.error(getErrorMessage(err, 'Failed to approve test case')),
      });
    });
    toast.success(`${selectedRows.length} test case${selectedRows.length !== 1 ? 's' : ''} approved`);
    setSelectedRows([]);
  };

  const handleBulkReject = () => {
    const reason = window.prompt('Enter a rejection reason for all selected');
    if (!reason) return;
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

  return (
    <PageContainer title="Test Cases" description="Review, approve, and manage generated test cases.">
      <div className="space-y-4">
        {/* Bulk Action Bar */}
        {bulkOpsEnabled && selectedRows.length > 0 && (
          <div className="flex items-center gap-3 rounded-lg border border-blue-200 bg-blue-50 p-4 dark:border-blue-900 dark:bg-blue-950">
            <span className="text-sm font-medium">
              {selectedRows.length} item{selectedRows.length !== 1 ? 's' : ''} selected
            </span>
            <div className="flex gap-2 ml-auto">
              <Button
                size="sm"
                className="bg-emerald-600 hover:bg-emerald-700"
                disabled={isMutating}
                onClick={handleBulkApprove}
              >
                <CheckCircle className="mr-1.5 h-4 w-4" /> Approve Selected ({selectedRows.length})
              </Button>
              <Button
                size="sm"
                variant="destructive"
                disabled={isMutating}
                onClick={handleBulkReject}
              >
                <XCircle className="mr-1.5 h-4 w-4" /> Reject Selected ({selectedRows.length})
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={isMutating}
                onClick={() => setSelectedRows([])}
              >
                Clear Selection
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
          <select
            className="h-9 rounded-md border bg-transparent px-3 text-sm"
            onChange={(e) => setFilters((p) => ({
              ...p,
              type: (e.target.value || undefined) as TestCaseType | undefined,
              page: 1,
            }))}
            defaultValue=""
          >
            <option value="">All Types</option>
            <option value="positive">Positive</option>
            <option value="negative">Negative</option>
            <option value="boundary">Boundary</option>
            <option value="edge_case">Edge Case</option>
          </select>
          <select
            className="h-9 rounded-md border bg-transparent px-3 text-sm"
            onChange={(e) => setFilters((p) => ({
              ...p,
              status: (e.target.value || undefined) as TestCaseStatus | undefined,
              page: 1,
            }))}
            defaultValue=""
          >
            <option value="">All Statuses</option>
            <option value="pending_review">Pending Review</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
          </select>
          <select
            className="h-9 rounded-md border bg-transparent px-3 text-sm"
            onChange={(e) => setFilters((p) => ({
              ...p,
              priority: (e.target.value || undefined) as TestCasePriority | undefined,
              page: 1,
            }))}
            defaultValue=""
          >
            <option value="">All Priorities</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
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
      />
    </PageContainer>
  );
}
