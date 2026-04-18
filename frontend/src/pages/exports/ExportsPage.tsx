import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { PageContainer } from '@/components/shared/PageContainer';
import { ErrorBoundary } from '@/components/shared/ErrorBoundary';
import { EmptyState } from '@/components/shared/EmptyState';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { AdvancedExportFilters } from '@/components/exports/AdvancedExportFilters';
import { ExportConfiguration, type ExportConfig } from '@/components/exports/ExportConfiguration';
import { ExportPreview } from '@/components/exports/ExportPreview';
import { ExportJobStatus } from '@/components/exports/ExportJobStatus';
import { useExportData, useDeleteExport } from '@/hooks/useDataOperationsMutations';
import { useExportHistory, useExportPreview, useExportModules } from '@/hooks/useExportHistory';
import { exportService } from '@/services/export.service';
import { Download, FileSpreadsheet, FileText, ChevronLeft, ChevronRight, Loader2, Code } from 'lucide-react';
import { cn } from '@/utils/cn';
import { toast } from 'sonner';
import type { ExportFormat, ExportFilters, ExportJob } from '@/types/export.types';
import { getErrorMessage } from '@/utils/http';
import { useFeatureFlag } from '@/providers/FeatureFlagsProvider';

const formats: { value: ExportFormat; label: string; icon: typeof FileText; desc: string }[] = [
  { value: 'csv', label: 'CSV', icon: FileText, desc: 'Comma-separated values' },
  { value: 'excel', label: 'Excel', icon: FileSpreadsheet, desc: 'Spreadsheet export' },
  { value: 'pdf', label: 'PDF', icon: FileText, desc: 'Document export' },
  { value: 'zephyr', label: 'Zephyr / Xray JSON', icon: Code, desc: 'For Jira test management import' },
];

const WIZARD_STEPS = [
  { id: 1, label: 'Format', anchor: 'step-format' },
  { id: 2, label: 'Filters', anchor: 'step-filters' },
  { id: 3, label: 'Fields', anchor: 'step-fields' },
  { id: 4, label: 'Preview & Export', anchor: 'step-preview' },
];

const downloadBlob = (blob: Blob, fileName: string) => {
  const url = window.URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  window.URL.revokeObjectURL(url);
};

const HISTORY_FORMATS = ['all', 'csv', 'excel', 'pdf', 'zephyr'] as const;
const HISTORY_STATUSES = ['all', 'completed', 'failed', 'processing', 'queued'] as const;

export function ExportsPage() {
  const [selectedFormat, setSelectedFormat] = useState<ExportFormat>('csv');
  const [filters, setFilters] = useState<ExportFilters>({});
  const [exportName, setExportName] = useState('');
  const [historyPage, setHistoryPage] = useState(1);
  const [historySortDesc, setHistorySortDesc] = useState(true);
  const [historyFormatFilter, setHistoryFormatFilter] = useState<string>('all');
  const [historyStatusFilter, setHistoryStatusFilter] = useState<string>('all');
  const [downloadingJobId, setDownloadingJobId] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [activeStep, setActiveStep] = useState(1);
  const historyPageSize = 10;
  const advancedFiltersEnabled = useFeatureFlag('advanced_filters');
  const exportTemplatesEnabled = useFeatureFlag('export_templates');
  const [config, setConfig] = useState<ExportConfig>({
    includeSteps: true,
    includeMetadata: true,
    includeTags: true,
    includeCost: false,
    includeHistory: false,
  });

  const exportMutation = useExportData();
  const deleteMutation = useDeleteExport();
  const { data: history } = useExportHistory();
  const { data: modules } = useExportModules();

  // Debounced preview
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

  // Auto-generated export name hint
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
        config: {
          includeSteps: config.includeSteps,
          includeMetadata: config.includeMetadata,
          includeTags: config.includeTags,
          includeCost: config.includeCost,
          includeHistory: config.includeHistory,
        },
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
      downloadBlob(blob, job.fileName ?? `test-cases-${job.id}.${job.format === 'zephyr' ? 'json' : job.format}`);
      toast.success('Download started');
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, 'Failed to download export'));
    } finally {
      setDownloadingJobId(null);
    }
  };

  const handleDelete = (jobId: string) => {
    if (deleteConfirmId !== jobId) {
      setDeleteConfirmId(jobId);
      toast.info('Click Delete again to confirm');
      return;
    }
    setDeleteConfirmId(null);
    deleteMutation.mutate(jobId, {
      onSuccess: () => toast.success('Export deleted'),
      onError: (error) => toast.error(getErrorMessage(error, 'Failed to delete export')),
    });
  };

  const handleStepClick = (stepId: number, anchor: string) => {
    setActiveStep(stepId);
    document.getElementById(anchor)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // Filter history
  const allJobs = history?.data ?? [];
  const filteredJobs = useMemo(() => {
    return allJobs.filter((job) => {
      if (historyFormatFilter !== 'all' && job.format !== historyFormatFilter) return false;
      if (historyStatusFilter !== 'all' && job.status !== historyStatusFilter) return false;
      return true;
    });
  }, [allJobs, historyFormatFilter, historyStatusFilter]);

  return (
    <PageContainer title="Exports" description="Export test cases in various formats with advanced filtering and configuration.">
      <ErrorBoundary>
        {/* Wizard Step Indicators */}
        <div className="mb-6 flex items-center justify-center gap-1">
          {WIZARD_STEPS.map((step, idx) => (
            <div key={step.id} className="flex items-center">
              <button
                onClick={() => handleStepClick(step.id, step.anchor)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors',
                  activeStep === step.id
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted text-muted-foreground hover:bg-muted/80',
                )}
              >
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-background/20 text-[10px] font-bold">
                  {step.id}
                </span>
                {step.label}
              </button>
              {idx < WIZARD_STEPS.length - 1 && (
                <div className="mx-1 h-px w-6 bg-border" />
              )}
            </div>
          ))}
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
                <input
                  type="text"
                  value={exportName}
                  onChange={(e) => setExportName(e.target.value)}
                  placeholder={autoName}
                  className="h-9 w-full rounded-md border bg-transparent px-3 text-sm placeholder:text-muted-foreground"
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
                      onClick={() => setSelectedFormat(value)}
                      className={cn(
                        'flex flex-col items-center gap-2 rounded-lg border p-4 text-center transition-colors hover:bg-muted/50',
                        selectedFormat === value && 'border-primary bg-primary/5'
                      )}
                    >
                      <Icon className={cn('h-8 w-8', selectedFormat === value ? 'text-primary' : 'text-muted-foreground')} />
                      <span className="font-medium">{label}</span>
                      <span className="text-xs text-muted-foreground">{desc}</span>
                    </button>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* Advanced Filters */}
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

            {/* Export Configuration */}
            {exportTemplatesEnabled && (
              <div id="step-fields">
                <ExportConfiguration config={config} onChange={setConfig} />
              </div>
            )}

            {/* Export Preview */}
            <div id="step-preview">
              <ExportPreview
                format={selectedFormat}
                estimatedRecords={estimatedRecords}
                estimatedSize={estimatedSize}
                estimatedTime={estimatedTime}
                isLoading={isPreviewLoading}
              />
            </div>

            {/* Export Button with Progress */}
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
                    variant="ghost"
                    size="sm"
                    onClick={() => setHistorySortDesc((v) => !v)}
                  >
                    Sort: {historySortDesc ? 'Newest first' : 'Oldest first'}
                  </Button>
                </div>
                {/* History Filters */}
                <div className="flex flex-wrap gap-2 mt-3">
                  <select
                    value={historyFormatFilter}
                    onChange={(e) => { setHistoryFormatFilter(e.target.value); setHistoryPage(1); }}
                    className="h-8 rounded-md border bg-transparent px-2 text-xs"
                  >
                    <option value="all">All Formats</option>
                    <option value="csv">CSV</option>
                    <option value="excel">Excel</option>
                    <option value="pdf">PDF</option>
                    <option value="zephyr">Zephyr</option>
                  </select>
                  <select
                    value={historyStatusFilter}
                    onChange={(e) => { setHistoryStatusFilter(e.target.value); setHistoryPage(1); }}
                    className="h-8 rounded-md border bg-transparent px-2 text-xs"
                  >
                    <option value="all">All Statuses</option>
                    <option value="completed">Completed</option>
                    <option value="failed">Failed</option>
                    <option value="processing">Processing</option>
                    <option value="queued">Queued</option>
                  </select>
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
                            onDelete={handleDelete}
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
                            size="sm"
                            variant="outline"
                            disabled={historyPage === 1}
                            onClick={() => setHistoryPage((p) => p - 1)}
                          >
                            <ChevronLeft className="h-4 w-4" />
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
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
    </PageContainer>
  );
}
