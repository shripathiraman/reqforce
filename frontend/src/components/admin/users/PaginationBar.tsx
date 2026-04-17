import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface PaginationBarProps {
  currentPage: number;
  totalPages: number;
  totalItems: number;
  perPage: number;
  onPerPageChange: (perPage: number) => void;
  onPreviousPage: () => void;
  onNextPage: () => void;
}

export function PaginationBar({
  currentPage,
  totalPages,
  totalItems,
  perPage,
  onPerPageChange,
  onPreviousPage,
  onNextPage,
}: PaginationBarProps) {
  return (
    <div className="bg-white border-t border-neutral-200 px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 text-sm text-neutral-600">
      {/* Left: rows per page */}
      <div className="flex items-center gap-3">
        <span className="text-sm font-medium text-neutral-900">Rows per page:</span>
        <Select value={String(perPage)} onValueChange={(value) => onPerPageChange(Number(value))}>
          <SelectTrigger className="w-24 h-10 border-neutral-200 text-sm rounded-lg hover:border-neutral-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-all outline-none">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="5">5</SelectItem>
            <SelectItem value="10">10</SelectItem>
            <SelectItem value="25">25</SelectItem>
            <SelectItem value="50">50</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Center: page info (optional on mobile) */}
      <div className="hidden sm:flex text-xs text-neutral-500">
        Showing <span className="font-semibold text-neutral-700 mx-1">{(currentPage - 1) * perPage + 1}</span>
        to <span className="font-semibold text-neutral-700 mx-1">{Math.min(currentPage * perPage, totalItems)}</span>
        of <span className="font-semibold text-neutral-700 mx-1">{totalItems}</span>
      </div>

      {/* Right: pagination controls */}
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={onPreviousPage}
          disabled={currentPage === 1}
          className="h-10 px-3 border-neutral-200 text-neutral-600 hover:bg-neutral-50 focus:outline focus:outline-2 focus:outline-blue-500 focus:outline-offset-0 active:scale-95 transition-all"
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <span className="text-xs text-neutral-700 font-medium min-w-[80px] text-center">
          Page {currentPage} of {totalPages || 1}
        </span>
        <Button
          variant="outline"
          size="sm"
          onClick={onNextPage}
          disabled={currentPage >= totalPages}
          className="h-10 px-3 border-neutral-200 text-neutral-600 hover:bg-neutral-50 focus:outline focus:outline-2 focus:outline-blue-500 focus:outline-offset-0 active:scale-95 transition-all"
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
