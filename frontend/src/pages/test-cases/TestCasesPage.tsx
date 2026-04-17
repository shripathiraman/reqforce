import { useState, useMemo } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import { formatDistanceToNow } from 'date-fns';
import { PageContainer } from '@/components/shared/PageContainer';
import { DataTable } from '@/components/shared/DataTable';
import { SearchInput } from '@/components/shared/SearchInput';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { PriorityBadge } from '@/components/shared/PriorityBadge';
import { TypeBadge } from '@/components/shared/TypeBadge';
import { ErrorBoundary } from '@/components/shared/ErrorBoundary';
import { EmptyState } from '@/components/shared/EmptyState';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { useTestCases, useTestCase } from '@/hooks/useTestCases';
import {
  useApproveTestCase,
  useRejectTestCase,
  useRegenerateTestCase,
  useEditTestCase,
} from '@/hooks/useTestCaseMutations';
import { toast } from 'sonner';
import { ClipboardList, CheckCircle, XCircle, Download, AlertTriangle } from 'lucide-react';
import { TestCaseDetailPanel } from './TestCaseDetailPanel';
import { TestCaseDetailPanelSkeleton } from './TestCaseDetailPanelSkeleton';
import { TestCaseEditor } from './TestCaseEditor';
import type { TestCase, TestCaseFilters, TestCasePriority, TestCaseStatus, TestCaseType } from '@/types/test-case.types';
import { getErrorMessage, getPaginatedItems } from '@/utils/http';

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
  const [filters, setFilters] = useState<TestCaseFilters>({ page: 1, pageSize: 10 });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedRows, setSelectedRows] = useState<TestCase[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const { data, isLoading } = useTestCases(filters);
  const { data: detailedCase, isLoading: isDetailLoading, error: detailError } = useTestCase(selectedId ?? '', !!selectedId);
  const approveMutation = useApproveTestCase();
  const rejectMutation = useRejectTestCase();
  const regenerateMutation = useRegenerateTestCase();
  const editMutation = useEditTestCase();

  const testCases = getPaginatedItems(data);
  const totalCount = data?.pagination?.total ?? data?.total ?? testCases.length;
  const totalPages = data?.pagination?.totalPages
    ?? data?.pages
    ?? Math.max(1, Math.ceil(totalCount / Math.max(filters.pageSize ?? 10, 1)));

  const handleSearch = (search: string) => {
    setFilters((prev) => ({ ...prev, search, page: 1 }));
    setSelectedRows([]);
  };

  const selectedCase = (detailedCase as TestCase | undefined) ?? testCases.find((tc: TestCase) => tc.id === selectedId);

  const handleApprove = (id: string) => {
    approveMutation.mutate(id, {
      onSuccess: () => {
        toast.success('Test case approved');
        setSelectedId(null);
      },
      onError: (error: unknown) => toast.error(getErrorMessage(error, 'Failed to approve test case')),
    });
  };

  const handleReject = (id: string) => {
    const reason = window.prompt('Enter a rejection reason');
    if (!reason) return;

    rejectMutation.mutate(
      { id, reason },
      {
        onSuccess: () => {
          toast.success('Test case rejected');
          setSelectedId(null);
        },
        onError: (error: unknown) => toast.error(getErrorMessage(error, 'Failed to reject test case')),
      },
    );
  };

  const handleRegenerate = (id: string) => {
    regenerateMutation.mutate(id, {
      onSuccess: () => {
        toast.success('Test case archived for regeneration');
        setSelectedId(null);
      },
      onError: (error: unknown) => toast.error(getErrorMessage(error, 'Failed to archive test case')),
    });
  };

  const handleEdit = (updates: Partial<TestCase>) => {
    if (!selectedId) return;
    editMutation.mutate(
      { id: selectedId, ...updates },
      {
        onSuccess: () => {
          toast.success('Test case updated');
          setEditingId(null);
          setSelectedId(null);
        },
        onError: (error: unknown) => toast.error(getErrorMessage(error, 'Failed to update test case')),
      },
    );
  };

  const isMutating = approveMutation.isPending || rejectMutation.isPending || regenerateMutation.isPending || editMutation.isPending;

  const handleBulkApprove = () => {
    selectedRows.forEach((tc) => handleApprove(tc.id));
    setSelectedRows([]);
  };

  const handleBulkReject = () => {
    const reason = window.prompt('Enter a rejection reason for all selected');
    if (!reason) return;
    selectedRows.forEach((tc) => {
      rejectMutation.mutate(
        { id: tc.id, reason },
        {
          onSuccess: () => {
            toast.success('Test cases rejected');
          },
        },
      );
    });
    setSelectedRows([]);
  };

  const handleBulkRegenerate = () => {
    selectedRows.forEach((tc) => handleRegenerate(tc.id));
    setSelectedRows([]);
  };

  return (
    <PageContainer title="Test Cases" description="Review, approve, and manage generated test cases.">
      <div className="space-y-4">
        {/* Bulk Action Bar */}
          {selectedRows.length > 0 && (
            <div className="flex items-center gap-3 rounded-lg border border-blue-200 bg-blue-50 p-4 dark:border-blue-900 dark:bg-blue-950">
              <span className="text-sm font-medium">{selectedRows.length} item{selectedRows.length !== 1 ? 's' : ''} selected</span>
              <div className="flex gap-2 ml-auto">
                <Button size="sm" className="bg-emerald-600 hover:bg-emerald-700" disabled={isMutating} onClick={handleBulkApprove}>
                  <CheckCircle className="mr-1.5 h-4 w-4" /> Approve Selected ({selectedRows.length})
                </Button>
                <Button size="sm" variant="destructive" disabled={isMutating} onClick={handleBulkReject}>
                  <XCircle className="mr-1.5 h-4 w-4" /> Reject Selected ({selectedRows.length})
                </Button>
                <Button size="sm" variant="outline" disabled={isMutating} onClick={() => setSelectedRows([])}>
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
                setSelectedId(row.id === selectedId ? null : row.id);
                setEditingId(null);
              }}
            />
          )}

          {/* Detail Panel or Editor */}
          {selectedId && isDetailLoading && (
            <TestCaseDetailPanelSkeleton />
          )}

          {selectedId && detailError && !isDetailLoading && (
            <div className="mt-4 flex flex-col items-center justify-center rounded-lg border border-destructive/20 bg-destructive/5 p-8 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10">
                <AlertTriangle className="h-6 w-6 text-destructive" />
              </div>
              <h3 className="mt-3 text-base font-semibold">Failed to load test case</h3>
              <p className="mt-1 text-sm text-muted-foreground">There was a problem loading the details for this test case.</p>
              <Button className="mt-4" variant="outline" size="sm" onClick={() => setSelectedId(null)}>Close</Button>
            </div>
          )}

          {editingId && selectedCase && !isDetailLoading && !detailError && (
            <ErrorBoundary
              fallback={
                <div className="mt-4 flex flex-col items-center justify-center rounded-lg border border-destructive/20 bg-destructive/5 p-8 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10">
                    <AlertTriangle className="h-6 w-6 text-destructive" />
                  </div>
                  <h3 className="mt-3 text-base font-semibold">Failed to load test case</h3>
                  <p className="mt-1 text-sm text-muted-foreground">There was a problem loading the editor for this test case.</p>
                  <Button className="mt-4" variant="outline" size="sm" onClick={() => { setEditingId(null); setSelectedId(null); }}>Close</Button>
                </div>
              }
            >
              <TestCaseEditor
                testCase={selectedCase}
                onSave={handleEdit}
                onCancel={() => setEditingId(null)}
                isMutating={isMutating}
              />
            </ErrorBoundary>
          )}

          {selectedCase && !editingId && !isDetailLoading && !detailError && (
            <ErrorBoundary
              fallback={
                <div className="mt-4 flex flex-col items-center justify-center rounded-lg border border-destructive/20 bg-destructive/5 p-8 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10">
                    <AlertTriangle className="h-6 w-6 text-destructive" />
                  </div>
                  <h3 className="mt-3 text-base font-semibold">Failed to load test case</h3>
                  <p className="mt-1 text-sm text-muted-foreground">There was a problem loading the details for this test case.</p>
                  <Button className="mt-4" variant="outline" size="sm" onClick={() => setSelectedId(null)}>Close</Button>
                </div>
              }
            >
              <TestCaseDetailPanel
                testCase={selectedCase}
                onClose={() => setSelectedId(null)}
                onEdit={() => setEditingId(selectedId)}
                onApprove={handleApprove}
                onReject={handleReject}
                onRegenerate={handleRegenerate}
                isMutating={isMutating}
              />
            </ErrorBoundary>
          )}
        </div>
    </PageContainer>
  );
}
