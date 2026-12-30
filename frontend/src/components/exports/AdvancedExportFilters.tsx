/**
 * Advanced Export Filters Component
 */

import { ChevronDown, X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { FilterSelect } from '@/components/shared/FilterSelect';
import { cn } from '@/utils/cn';
import type { ExportFilters } from '@/types/export.types';
import { Input } from '@/components/ui/input';

interface AdvancedExportFiltersProps {
  filters: ExportFilters;
  onChange: (filters: ExportFilters) => void;
  onReset: () => void;
  modules?: string[];
}

const STATUS_OPTIONS = [
  { value: '', label: 'All Statuses' },
  { value: 'pending_review', label: 'Pending Review' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'archived', label: 'Archived' },
];

const PRIORITY_OPTIONS = [
  { value: '', label: 'All Priorities' },
  { value: 'high', label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' },
];

const TEST_CASE_TYPES = [
  { value: '', label: 'All Types' },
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
              <Button
                variant="ghost"
                size="sm"
                onClick={onReset}
                className="h-auto p-0 text-xs text-primary hover:text-primary hover:bg-transparent"
                type="button"
              >
                Clear All Filters
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2">
            {activeFilters > 0 && (
              <span className="inline-flex items-center rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">
                {activeFilters} active
              </span>
            )}
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={() => setIsExpanded(!isExpanded)}
              type="button"
              aria-label={isExpanded ? 'Collapse filters' : 'Expand filters'}
            >
              <ChevronDown className={cn("h-4 w-4 transition-transform", isExpanded && "rotate-180")} />
            </Button>
          </div>
        </div>
      </CardHeader>

      {isExpanded && (
        <CardContent className="space-y-4 pt-0">
          <div className="grid gap-3 sm:grid-cols-2">
            {/* Status Filter */}
            <div>
              <span className="block text-xs font-medium text-muted-foreground mb-2">
                Status
              </span>
              <FilterSelect
                label="Status"
                value={filters.status || ''}
                onValueChange={(val) => handleFilterChange('status', val)}
                options={STATUS_OPTIONS}
                placeholder="All Statuses"
              />
            </div>

            {/* Priority Filter */}
            <div>
              <span className="block text-xs font-medium text-muted-foreground mb-2">
                Priority
              </span>
              <FilterSelect
                label="Priority"
                value={filters.priority || ''}
                onValueChange={(val) => handleFilterChange('priority', val)}
                options={PRIORITY_OPTIONS}
                placeholder="All Priorities"
              />
            </div>

            {/* Test Case Type Filter */}
            <div>
              <span className="block text-xs font-medium text-muted-foreground mb-2">
                Test Case Type
              </span>
              <FilterSelect
                label="Test Case Type"
                value={filters.testCaseType || ''}
                onValueChange={(val) => handleFilterChange('testCaseType', val)}
                options={TEST_CASE_TYPES}
                placeholder="All Types"
              />
            </div>

            {/* Module Filter - Dropdown populated from API */}
            <div>
              <span className="block text-xs font-medium text-muted-foreground mb-2">
                Module
              </span>
              <FilterSelect
                label="Module"
                value={filters.module || ''}
                onValueChange={(val) => handleFilterChange('module', val)}
                options={[
                  { value: '', label: 'All Modules' },
                  ...modules.map((mod) => ({ value: mod, label: mod })),
                ]}
                placeholder="All Modules"
              />
            </div>

            {/* Jira Ticket Key Filter */}
            <div>
              <label htmlFor="export-jira-ticket" className="block text-xs font-medium text-muted-foreground mb-2">
                Jira Ticket
              </label>
              <Input
                id="export-jira-ticket"
                type="text"
                value={filters.ticketKey || ''}
                onChange={(e) => handleFilterChange('ticketKey', e.target.value)}
                placeholder="e.g. TES-1, TES-5"
                className="h-9 text-sm"
              />
            </div>

            {/* Start Date */}
            <div>
              <label htmlFor="export-from-date" className="block text-xs font-medium text-muted-foreground mb-2">
                From Date
              </label>
              <Input
                id="export-from-date"
                type="date"
                value={filters.startDate || ''}
                onChange={(e) => handleFilterChange('startDate', e.target.value)}
                className="h-9 text-sm"
              />
            </div>

            {/* End Date */}
            <div>
              <label htmlFor="export-to-date" className="block text-xs font-medium text-muted-foreground mb-2">
                To Date
              </label>
              <Input
                id="export-to-date"
                type="date"
                value={filters.endDate || ''}
                onChange={(e) => handleFilterChange('endDate', e.target.value)}
                className="h-9 text-sm"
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
