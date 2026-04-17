/**
 * Advanced Export Filters Component
 */

import { ChevronDown, X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/utils/cn';
import type { ExportFilters } from '@/types/export.types';

interface AdvancedExportFiltersProps {
  filters: ExportFilters;
  onChange: (filters: ExportFilters) => void;
  onReset: () => void;
  modules?: string[];
}

const STATUS_OPTIONS = [
  { value: 'pending_review', label: 'Pending Review' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'completed', label: 'Completed' },
];

const PRIORITY_OPTIONS = [
  { value: 'critical', label: 'Critical' },
  { value: 'high', label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' },
];

const TEST_CASE_TYPES = [
  { value: 'positive', label: 'Positive' },
  { value: 'negative', label: 'Negative' },
  { value: 'boundary', label: 'Boundary' },
  { value: 'edge_case', label: 'Edge Case' },
];

export function AdvancedExportFilters({
  filters,
  onChange,
  onReset,
  modules = [],
}: AdvancedExportFiltersProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  const activeFilters = Object.values(filters).filter(v => v).length;

  const handleFilterChange = (key: keyof ExportFilters, value: string) => {
    onChange({
      ...filters,
      [key]: value || undefined,
    });
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <CardTitle className="text-base">Advanced Filters</CardTitle>
            {activeFilters > 0 && (
              <button
                onClick={onReset}
                className="text-xs text-primary hover:underline"
                type="button"
              >
                Clear All Filters
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            {activeFilters > 0 && (
              <span className="inline-flex items-center rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">
                {activeFilters} active
              </span>
            )}
            <button
              onClick={() => setIsExpanded(!isExpanded)}
              className="p-1 hover:bg-muted rounded"
            >
              <ChevronDown className={cn("h-4 w-4 transition-transform", isExpanded && "rotate-180")} />
            </button>
          </div>
        </div>
      </CardHeader>

      {isExpanded && (
        <CardContent className="space-y-4 pt-0">
          <div className="grid gap-3 sm:grid-cols-2">
            {/* Status Filter */}
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-2">
                Status
              </label>
              <select
                value={filters.status || ''}
                onChange={(e) => handleFilterChange('status', e.target.value)}
                className="h-9 w-full rounded-md border bg-transparent px-3 text-sm"
              >
                <option value="">All Statuses</option>
                {STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Priority Filter */}
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-2">
                Priority
              </label>
              <select
                value={filters.priority || ''}
                onChange={(e) => handleFilterChange('priority', e.target.value)}
                className="h-9 w-full rounded-md border bg-transparent px-3 text-sm"
              >
                <option value="">All Priorities</option>
                {PRIORITY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Test Case Type Filter */}
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-2">
                Test Case Type
              </label>
              <select
                value={filters.testCaseType || ''}
                onChange={(e) => handleFilterChange('testCaseType', e.target.value)}
                className="h-9 w-full rounded-md border bg-transparent px-3 text-sm"
              >
                <option value="">All Types</option>
                {TEST_CASE_TYPES.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Module Filter - Dropdown populated from API */}
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-2">
                Module
              </label>
              <select
                value={filters.module || ''}
                onChange={(e) => handleFilterChange('module', e.target.value)}
                className="h-9 w-full rounded-md border bg-transparent px-3 text-sm"
              >
                <option value="">All Modules</option>
                {modules.map((mod) => (
                  <option key={mod} value={mod}>
                    {mod}
                  </option>
                ))}
              </select>
            </div>

            {/* Jira Ticket Key Filter */}
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-2">
                Jira Ticket
              </label>
              <input
                type="text"
                value={filters.ticketKey || ''}
                onChange={(e) => handleFilterChange('ticketKey', e.target.value)}
                placeholder="e.g. TES-1, TES-5"
                className="h-9 w-full rounded-md border bg-transparent px-3 text-sm placeholder:text-muted-foreground"
              />
            </div>

            {/* Start Date */}
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-2">
                From Date
              </label>
              <input
                type="date"
                value={filters.startDate || ''}
                onChange={(e) => handleFilterChange('startDate', e.target.value)}
                className="h-9 w-full rounded-md border bg-transparent px-3 text-sm"
              />
            </div>

            {/* End Date */}
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-2">
                To Date
              </label>
              <input
                type="date"
                value={filters.endDate || ''}
                onChange={(e) => handleFilterChange('endDate', e.target.value)}
                className="h-9 w-full rounded-md border bg-transparent px-3 text-sm"
              />
            </div>
          </div>

          {activeFilters > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={onReset}
              className="w-full sm:w-auto"
            >
              <X className="mr-1.5 h-4 w-4" /> Clear Filters
            </Button>
          )}
        </CardContent>
      )}
    </Card>
  );
}
