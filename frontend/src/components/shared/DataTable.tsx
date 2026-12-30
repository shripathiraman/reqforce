import { useEffect, useState } from 'react';
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  getPaginationRowModel,
  getFilteredRowModel,
  flexRender,
  type ColumnDef,
  type SortingState,
  type ColumnFiltersState,
  type RowSelectionState,
  type VisibilityState,
} from '@tanstack/react-table';
import { ChevronUp, ChevronDown, ChevronsUpDown, ChevronLeft, ChevronRight, Rows3 } from 'lucide-react';
import { cn } from '@/utils/cn';
import { DEFAULT_PAGE_SIZE, PAGE_SIZE_OPTIONS } from '@/config/constants';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { EmptyState } from '@/components/shared/EmptyState';

interface DataTableProps<TData> {
  columns: ColumnDef<TData, unknown>[];
  data: TData[];
  onRowClick?: (row: TData) => void;
  enableRowSelection?: boolean;
  onSelectionChange?: (rows: TData[]) => void;
  pageSize?: number;
  isLoading?: boolean;
  className?: string;
  columnVisibility?: VisibilityState;
  manualPagination?: boolean;
  currentPage?: number;
  totalPages?: number;
  totalCount?: number;
  onPageChange?: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
  selectionTotalCount?: number;
  manualSorting?: boolean;
  sorting?: SortingState;
  onSortingChange?: (sorting: SortingState) => void;
}

export function DataTable<TData>({
  columns,
  data,
  onRowClick,
  enableRowSelection = false,
  onSelectionChange,
  pageSize = DEFAULT_PAGE_SIZE,
  isLoading,
  className,
  columnVisibility,
  manualPagination = false,
  currentPage = 1,
  totalPages,
  totalCount,
  onPageChange,
  onPageSizeChange,
  selectionTotalCount,
  manualSorting = false,
  sorting: controlledSorting,
  onSortingChange: onSortingChangeProp,
}: DataTableProps<TData>) {
  const [internalSorting, setInternalSorting] = useState<SortingState>([]);
  const effectiveSorting = controlledSorting !== undefined ? controlledSorting : internalSorting;
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [pagination, setPagination] = useState({
    pageIndex: 0,
    pageSize,
  });

  useEffect(() => {
    if (!manualPagination) {
      setPagination((prev) => ({ ...prev, pageSize }));
    }
  }, [manualPagination, pageSize]);

  const manualPageIndex = Math.max(currentPage - 1, 0);
  const controlledPagination = manualPagination
    ? { pageIndex: manualPageIndex, pageSize }
    : pagination;

  const table = useReactTable({
    data,
    columns,
    state: {
      sorting: effectiveSorting,
      columnFilters,
      rowSelection,
      pagination: controlledPagination,
      ...(columnVisibility !== undefined && { columnVisibility }),
    },
    onSortingChange: (updater) => {
      const next = typeof updater === 'function' ? updater(effectiveSorting) : updater;
      setInternalSorting(next);
      onSortingChangeProp?.(next);
    },
    onColumnFiltersChange: setColumnFilters,
    manualSorting,
    onPaginationChange: (updater) => {
      const next = typeof updater === 'function' ? updater(controlledPagination) : updater;

      if (manualPagination) {
        if (next.pageSize !== pageSize) {
          onPageSizeChange?.(next.pageSize);
        }
        if (next.pageIndex !== manualPageIndex) {
          onPageChange?.(next.pageIndex + 1);
        }
        return;
      }

      setPagination(next);
    },
    onRowSelectionChange: (updater) => {
      const next = typeof updater === 'function' ? updater(rowSelection) : updater;
      setRowSelection(next);
      if (onSelectionChange) {
        const selectedRows = Object.keys(next)
          .filter((k) => next[k])
          .map((k) => data[Number(k)]);
        onSelectionChange(selectedRows);
      }
    },
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    ...(manualPagination ? {} : { getPaginationRowModel: getPaginationRowModel() }),
    getFilteredRowModel: getFilteredRowModel(),
    enableRowSelection,
    manualPagination,
    pageCount: manualPagination ? Math.max(totalPages ?? 1, 1) : undefined,
    initialState: { pagination: { pageSize } },
  });

  const selectedCount = table.getFilteredSelectedRowModel().rows.length;
  const selectedTotal = selectionTotalCount
    ?? (manualPagination ? totalCount ?? data.length : table.getFilteredRowModel().rows.length);
  const effectiveTotalPages = manualPagination
    ? Math.max(totalPages ?? 1, 1)
    : Math.max(table.getPageCount(), 1);
  const effectiveCurrentPage = manualPagination
    ? Math.min(Math.max(currentPage, 1), effectiveTotalPages)
    : table.getState().pagination.pageIndex + 1;

  return (
    <div className={cn('space-y-4', className)}>
      <div className="rounded-md border">
        <table className="w-full caption-bottom text-sm">
          <thead className="[&_tr]:border-b">
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id} className="border-b transition-colors hover:bg-muted/50">
                {headerGroup.headers.map((header) => (
                  <th
                    key={header.id}
                    className="h-10 px-4 text-left align-middle font-medium text-muted-foreground [&:has([role=checkbox])]:pr-0"
                    style={{ width: header.getSize() !== 150 ? header.getSize() : undefined }}
                  >
                    {header.isPlaceholder ? null : header.column.getCanSort() ? (
                      <button
                        className="flex items-center gap-1 hover:text-foreground"
                        onClick={header.column.getToggleSortingHandler()}
                      >
                        {flexRender(header.column.columnDef.header, header.getContext())}
                        {header.column.getIsSorted() === 'asc' ? (
                          <ChevronUp className="h-4 w-4" />
                        ) : header.column.getIsSorted() === 'desc' ? (
                          <ChevronDown className="h-4 w-4" />
                        ) : (
                          <ChevronsUpDown className="h-3.5 w-3.5 opacity-50" />
                        )}
                      </button>
                    ) : (
                      flexRender(header.column.columnDef.header, header.getContext())
                    )}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody className="[&_tr:last-child]:border-0">
            {isLoading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <tr key={i} className="border-b">
                  {columns.map((_, j) => (
                    <td key={j} className="px-4 py-3">
                      <div className="h-4 w-3/4 animate-pulse rounded bg-muted" />
                    </td>
                  ))}
                </tr>
              ))
            ) : table.getRowModel().rows.length ? (
              table.getRowModel().rows.map((row) => (
                <tr
                  key={row.id}
                  data-state={row.getIsSelected() && 'selected'}
                  className={cn(
                    'border-b transition-colors hover:bg-muted/50 data-[state=selected]:bg-muted',
                    onRowClick && 'cursor-pointer'
                  )}
                  onClick={() => onRowClick?.(row.original)}
                >
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id} className="px-4 py-3 align-middle [&:has([role=checkbox])]:pr-0">
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={columns.length} className="p-0">
                  <EmptyState
                    icon={Rows3}
                    title="No results"
                    description="Try adjusting your filters or search query."
                    className="min-h-[200px] rounded-none border-0"
                  />
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between px-2">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          {enableRowSelection && (
            <span>{selectedCount} of {selectedTotal} selected</span>
          )}
        </div>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">Rows per page</span>
            <Select
              value={String(manualPagination ? pageSize : table.getState().pagination.pageSize)}
              onValueChange={(val) => {
                const nextSize = Number(val);
                if (manualPagination) {
                  onPageSizeChange?.(nextSize);
                  return;
                }
                table.setPageSize(nextSize);
              }}
            >
              <SelectTrigger aria-label="Rows per page" className="h-8 w-[70px] text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent side="top">
                {PAGE_SIZE_OPTIONS.map((size) => (
                  <SelectItem key={size} value={String(size)}>{size}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <span className="text-sm text-muted-foreground">
            Page {effectiveCurrentPage} of {effectiveTotalPages}
          </span>
          <div className="flex gap-1">
            <Button
              variant="outline"
              size="icon"
              aria-label="Previous page"
              className="h-8 w-8"
              onClick={() => {
                if (manualPagination) {
                  onPageChange?.(Math.max(effectiveCurrentPage - 1, 1));
                  return;
                }
                table.previousPage();
              }}
              disabled={manualPagination ? effectiveCurrentPage <= 1 : !table.getCanPreviousPage()}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              size="icon"
              aria-label="Next page"
              className="h-8 w-8"
              onClick={() => {
                if (manualPagination) {
                  onPageChange?.(Math.min(effectiveCurrentPage + 1, effectiveTotalPages));
                  return;
                }
                table.nextPage();
              }}
              disabled={manualPagination ? effectiveCurrentPage >= effectiveTotalPages : !table.getCanNextPage()}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
