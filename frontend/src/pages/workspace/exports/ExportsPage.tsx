import { useEffect, useMemo, useRef, useState } from 'react';
import { PageContainer } from '@/components/shared/PageContainer';
import { ErrorBoundary } from '@/components/shared/ErrorBoundary';
import { EmptyState } from '@/components/shared/EmptyState';
import { FilterSelect } from '@/components/shared/FilterSelect';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { AdvancedExportFilters } from '@/components/exports/AdvancedExportFilters';
import { ExportConfiguration, type ExportConfig } from '@/components/exports/ExportConfiguration';
import { ExportPreview } from '@/components/exports/ExportPreview';
import { ExportJobStatus } from '@/components/exports/ExportJobStatus';
import { useExportData, useDeleteExport } from '@/hooks/useDataOperationsMutations';
import { useExportHistory, useExportPreview, useExportModules } from '@/hooks/useExportHistory';
import { exportService } from '@/services/export.service';
import {
  Download,
  FileSpreadsheet,
  FileText,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Code,
  ArrowUpDown,
} from 'lucide-react';
import { cn } from '@/utils/cn';
import { toast } from 'sonner';
import type { ExportFormat, ExportFilters, ExportJob } from '@/types/export.types';
import { getErrorMessage } from '@/utils/http';
import { useFeatureFlag } from '@/hooks/useFeatureFlags';

const formats: { value: ExportFormat; label: string; icon: typeof FileText; desc: string }[] = [
  { value: 'csv', label: 'CSV', icon: FileText, desc: 'Comma-separated values' },
  { value: 'excel', label: 'Excel', icon: FileSpreadsheet, desc: 'Spreadsheet export' },
  { value: 'zephyr', label: 'Zephyr / Xray JSON', icon: Code, desc: 'For Jira test management import' },
  { value: 'gherkin', label: 'Gherkin', icon: FileText, desc: 'Given, When, Then feature file' },
];

const WIZARD_STEPS = [
  { id: 1, label: 'Format', anchor: 'step-format' },
  { id: 2, label: 'Filters', anchor: 'step-filters' },
  { id: 3, label: 'Fields', anchor: 'step-fields' },
  { id: 4, label: 'Preview & Export', anchor: 'step-preview' },
];

/**
 * A step is unlocked if:
 * - It is step 1 (always accessible)
 * - It is step 2 and a format has been chosen (format always pre-selected, so step 2 is accessible)
 * - It is step 3 and the advancedFilters feature is enabled AND the user has visited step 2
 * - It is step 4 and the user has visited at least step 2
 * The maxVisitedStep param tracks how far the user has actively progressed.
 */
function isStepUnlocked(
  stepId: number,
  selectedFormat: string,
  advancedFiltersEnabled: boolean,
  exportTemplatesEnabled: boolean,
  maxVisitedStep: number,
): boolean {
  if (stepId === 1) return true;
  if (stepId === 2) return !!selectedFormat;
  // Step 3 (Fields config) is only shown/unlocked when the template feature is on
  // AND the user has progressed past step 2
  if (stepId === 3) return exportTemplatesEnabled && maxVisitedStep >= 2;
  // Step 4 (Preview & Export) requires having gone through either filters or fields
  if (stepId === 4) return maxVisitedStep >= 2;
  return false;
}

const downloadBlob = (blob: Blob, fileName: string) => {
  const url = window.URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  window.URL.revokeObjectURL(url);
};

export function ExportsPage() {
  const [selectedFormat, setSelectedFormat] = useState<ExportFormat>('csv');
  const [filters, setFilters] = useState<ExportFilters>({});
  const [exportName, setExportName] = useState('');
  const [historyPage, setHistoryPage] = useState(1);
  const [historySortDesc, setHistorySortDesc] = useState(true);
  const [historyFormatFilter, setHistoryFormatFilter] = useState<string>('');
  const [historyStatusFilter, setHistoryStatusFilter] = useState<string>('');
  const [downloadingJobId, setDownloadingJobId] = useState<string | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [activeStep, setActiveStep] = useState(1);
  const [maxVisitedStep, setMaxVisitedStep] = useState(1);
  const historyPageSize = 10;
  const advancedFiltersEnabled = useFeatureFlag('advanced_filters');
  const exportTemplatesEnabled = useFeatureFlag('export_templates');
  const [config, setConfig] = useState<ExportConfig>({
    includeSteps: true,
    includeMetadata: true,
    includeTags: true,
  });

  const exportMutation = useExportData();
  const deleteMutation = useDeleteExport();
  const { data: history } = useExportHistory();
  const { data: modules } = useExportModules();

  const [debouncedFilters, setDebouncedFilters] = useState<ExportFilters>({});
  const debounceTimer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    debounceTimer.current = setTimeout(() => {
      setDebouncedFilters(filters);
    }, 500);
    return () => {
      if (debounceTimer.current) clearTimeout(debounceTimer.current);
    };
  }, [filters]);

  const { data: previewData, isLoading: isPreviewLoading } = useExportPreview(
    debouncedFilters,
    selectedFormat,
    true,
  );

  const estimatedRecords = previewData?.records ?? 0;
  const estimatedSize = previewData?.estimatedSize ?? '—';
  const estimatedTime = previewData?.estimatedTime ?? '—';

  const autoName = useMemo(() => {
    const date = new Date().toISOString().slice(0, 10);
    const modulePart = filters.module ? filters.module.toLowerCase().replace(/\s+/g, '-') : 'all';
    return `${modulePart}-${selectedFormat}-${date}`;
  }, [filters.module, selectedFormat]);

  const handleExport = () => {
    exportMutation.mutate(
      {
        format: selectedFormat,
        filters,
        config,
        exportName: exportName || undefined,
      },
      {
        onSuccess: (job) => {
          const name = job.exportName || job.fileName || autoName;
          toast.success(`Export ready — ${name}`);
        },
        onError: (error: unknown) => toast.error(getErrorMessage(error, 'Failed to export test cases')),
      },
    );
  };

  const handleDownload = async (job: ExportJob) => {
    setDownloadingJobId(job.id);
    try {
      const blob = await exportService.downloadExport(job.id);
      downloadBlob(blob, job.fileName ?? `test-cases-${job.id}.${({ zephyr: 'json', gherkin: 'feature' } as Record<string, string>)[job.format] ?? job.format}`);
      toast.success('Download started');
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, 'Failed to download export'));
    } finally {
      setDownloadingJobId(null);
    }
  };

  const handleDeleteConfirm = () => {
    if (!deleteTargetId) return;
    deleteMutation.mutate(deleteTargetId, {
      onSuccess: () => {
        toast.success('Export deleted');
        setDeleteTargetId(null);
      },
      onError: (error) => toast.error(getErrorMessage(error, 'Failed to delete export')),
    });
  };

  const handleStepClick = (stepId: number, anchor: string) => {
    setActiveStep(stepId);
    setMaxVisitedStep((prev) => Math.max(prev, stepId));
    document.getElementById(anchor)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const allJobs = history?.data ?? [];
  const filteredJobs = useMemo(() => {
    return allJobs.filter((job) => {
      if (historyFormatFilter && job.format !== historyFormatFilter) return false;
      if (historyStatusFilter && job.status !== historyStatusFilter) return false;
      return true;
    });
  }, [allJobs, historyFormatFilter, historyStatusFilter]);

  return (
    <PageContainer title="Exports" description="Export test cases in various formats with advanced filtering and configuration.">
      <ErrorBoundary>
        {/* Wizard Step Indicators */}
        <div className="mb-6 flex items-center justify-center gap-1">
          {WIZARD_STEPS.map((step, idx) => {
            const unlocked = isStepUnlocked(step.id, selectedFormat, advancedFiltersEnabled, exportTemplatesEnabled, maxVisitedStep);
            const isActive = activeStep === step.id;
            const isCompleted = activeStep > step.id;
            return (
              <div key={step.id} className="flex items-center">
                <button
                  onClick={() => unlocked && handleStepClick(step.id, step.anchor)}
                  disabled={!unlocked}
                  aria-disabled={!unlocked}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors',
                    isActive
                      ? 'bg-primary text-primary-foreground'
                      : isCompleted && unlocked
                        ? 'bg-primary/15 text-primary hover:bg-primary/20'
                        : unlocked
                          ? 'bg-muted text-foreground hover:bg-muted/80'
                          : 'bg-muted/40 text-muted-foreground/40 cursor-not-allowed',
                  )}
                >
                  <span className={cn(
                    'inline-flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold',
                    isActive ? 'bg-primary-foreground/20 text-primary-foreground' : 'bg-background text-foreground',
                  )}>
                    {isCompleted && unlocked ? '✓' : step.id}
                  </span>
                  {step.label}
                  {!unlocked && <span className="text-[10px] opacity-60">🔒</span>}
                </button>
                {idx < WIZARD_STEPS.length - 1 && (
                  <div className="mx-1 h-px w-6 bg-border" />
                )}
              </div>
            );
          })}
        </div>

        <div className="grid gap-6 lg:grid-cols-4">
          {/* Export Configuration Panel */}
          <div className="lg:col-span-2 space-y-6">
            {/* Export Name */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Export Name</CardTitle>
              </CardHeader>
              <CardContent>
                <Input
                  type="text"
                  aria-label="Export Name"
                  maxLength={255}
                  value={exportName}
                  onChange={(e) => setExportName(e.target.value)}
                  placeholder={autoName}
                />
                <p className="mt-1.5 text-xs text-muted-foreground">
                  Leave blank to auto-generate: {autoName}
                </p>
              </CardContent>
            </Card>

            {/* Format Selection */}
            <Card id="step-format">
              <CardHeader>
                <CardTitle className="text-base">Step 1: Select Format</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid gap-3 sm:grid-cols-2">
                  {formats.map(({ value, label, icon: Icon, desc }) => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={selectedFormat === value}
                      onClick={() => setSelectedFormat(value)}
                      className={cn(
                        'flex flex-col items-center gap-2 rounded-lg border p-4 text-center transition-colors hover:bg-muted/50',
                        selectedFormat === value && 'border-primary bg-primary/5'
                      )}
                    >
                      <Icon className={cn('h-8 w-8', selectedFormat === value ? 'text-primary' : 'text-muted-foreground')} />
                      <span className="font-medium">{label}</span>
                      <span className="text-xs text-foreground/80">{desc}</span>
                    </button>
                  ))}
                </div>
              </CardContent>
            </Card>

            {advancedFiltersEnabled && (
              <div id="step-filters">
                <AdvancedExportFilters
                  filters={filters}
                  onChange={setFilters}
                  onReset={() => setFilters({})}
                  modules={modules ?? []}
                />
              </div>
            )}

            {exportTemplatesEnabled && (
              <div id="step-fields">
                <ExportConfiguration config={config} onChange={setConfig} />
              </div>
            )}

            <div id="step-preview">
              <ExportPreview
                format={selectedFormat}
                estimatedRecords={estimatedRecords}
                estimatedSize={estimatedSize}
                estimatedTime={estimatedTime}
                isLoading={isPreviewLoading}
              />
            </div>

            <div className="space-y-3">
              <Button
                onClick={handleExport}
                disabled={exportMutation.isPending}
                size="lg"
                className="w-full"
              >
                {exportMutation.isPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Generating export...
                  </>
                ) : (
                  <>
                    <Download className="mr-2 h-4 w-4" />
                    Export as {selectedFormat.toUpperCase()}
                  </>
                )}
              </Button>
              {exportMutation.isPending && (
                <div className="space-y-2">
                  <div className="h-2 rounded-full bg-muted overflow-hidden">
                    <div className="h-full bg-primary animate-pulse w-3/4 transition-all" />
                  </div>
                  <p className="text-xs text-center text-muted-foreground">
                    Processing {estimatedRecords.toLocaleString()} records...
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Export History Panel */}
          <div className="lg:col-span-2">
            <Card className="h-full">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-base">Export History</CardTitle>
                    <CardDescription>Recently created exports</CardDescription>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setHistorySortDesc((v) => !v)}
                    title={historySortDesc ? 'Sort oldest first' : 'Sort newest first'}
                  >
                    <ArrowUpDown className="mr-1.5 h-3.5 w-3.5" />
                    {historySortDesc ? 'Newest' : 'Oldest'}
                  </Button>
                </div>
                {/* History Filters */}
                <div className="flex flex-wrap gap-2 mt-3">
                  <FilterSelect
                    label="Format"
                    value={historyFormatFilter}
                    onValueChange={(val) => { setHistoryFormatFilter(val); setHistoryPage(1); }}
                    placeholder="All Formats"
                    options={[
                      { value: '', label: 'All Formats' },
                      { value: 'csv', label: 'CSV' },
                      { value: 'excel', label: 'Excel' },
                      { value: 'pdf', label: 'PDF' },
                      { value: 'zephyr', label: 'Zephyr' },
                      { value: 'gherkin', label: 'Gherkin' },
                    ]}
                    triggerClassName="h-8 text-xs"
                  />
                  <FilterSelect
                    label="Export status"
                    value={historyStatusFilter}
                    onValueChange={(val) => { setHistoryStatusFilter(val); setHistoryPage(1); }}
                    placeholder="All Statuses"
                    options={[
                      { value: '', label: 'All Statuses' },
                      { value: 'completed', label: 'Completed' },
                      { value: 'failed', label: 'Failed' },
                      { value: 'processing', label: 'Processing' },
                      { value: 'queued', label: 'Queued' },
                    ]}
                    triggerClassName="h-8 text-xs"
                  />
                </div>
              </CardHeader>
              <CardContent>
                {filteredJobs.length === 0 ? (
                  <EmptyState
                    title="No exports yet"
                    description="Your export history will appear here."
                    className="min-h-[400px]"
                  />
                ) : (
                  <>
                    <div className="space-y-3">
                      {(() => {
                        const sorted = [...filteredJobs].sort((a, b) => {
                          const diff = new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
                          return historySortDesc ? diff : -diff;
                        });
                        const start = (historyPage - 1) * historyPageSize;
                        const paged = sorted.slice(start, start + historyPageSize);
                        return paged.map((job) => (
                          <ExportJobStatus
                            key={job.id}
                            job={job}
                            onDownload={handleDownload}
                            onDelete={(jobId) => setDeleteTargetId(jobId)}
                            isLoading={deleteMutation.isPending}
                            isDownloading={downloadingJobId === job.id}
                          />
                        ));
                      })()}
                    </div>
                    {filteredJobs.length > historyPageSize && (
                      <div className="flex items-center justify-between mt-4 pt-4 border-t">
                        <span className="text-sm text-muted-foreground">
                          Page {historyPage} of {Math.ceil(filteredJobs.length / historyPageSize)}
                        </span>
                        <div className="flex gap-2">
                          <Button
                            size="icon"
                            variant="outline"
                            className="h-8 w-8"
                            aria-label="Previous page"
                            disabled={historyPage === 1}
                            onClick={() => setHistoryPage((p) => p - 1)}
                          >
                            <ChevronLeft className="h-4 w-4" />
                          </Button>
                          <Button
                            size="icon"
                            variant="outline"
                            className="h-8 w-8"
                            aria-label="Next page"
                            disabled={historyPage >= Math.ceil(filteredJobs.length / historyPageSize)}
                            onClick={() => setHistoryPage((p) => p + 1)}
                          >
                            <ChevronRight className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </ErrorBoundary>

      {/* Delete confirmation dialog */}
      <ConfirmDialog
        open={!!deleteTargetId}
        onOpenChange={(open) => { if (!open) setDeleteTargetId(null); }}
        title="Delete export?"
        description="This export file will be permanently removed and cannot be recovered."
        confirmLabel="Delete"
        variant="destructive"
        onConfirm={handleDeleteConfirm}
        loading={deleteMutation.isPending}
      />
    </PageContainer>
  );
}
