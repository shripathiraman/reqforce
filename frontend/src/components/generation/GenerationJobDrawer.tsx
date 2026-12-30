import { format } from 'date-fns';
import { RotateCcw, Square, ExternalLink, X, ChevronUp, ChevronDown } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { useGenerationJobDetail } from '@/hooks/useGenerationQueue';
import type { GenerationJob } from '@/types/generation.types';

interface GenerationJobDrawerProps {
  jobId: string | null;
  onClose: () => void;
  onRetry: (jobId: string) => void;
  onCancel: (jobId: string) => void;
  onNavigate?: (direction: 'prev' | 'next') => void;
  hasPrev?: boolean;
  hasNext?: boolean;
}

function InfoRow({ label, value }: { label: string; value: React.ReactNode }) {
  if (value === undefined || value === null || value === '') return null;
  return (
    <div className="flex justify-between py-1.5 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium text-right max-w-[60%] truncate">{value}</span>
    </div>
  );
}

function SectionHeader({ title }: { title: string }) {
  return <h4 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mt-5 mb-2">{title}</h4>;
}

function formatDate(val?: string | null) {
  if (!val) return '—';
  return format(new Date(val), 'MMM d, yyyy HH:mm:ss');
}

function computeDuration(startedAt?: string | null, completedAt?: string | null) {
  if (!startedAt || !completedAt) return '—';
  const ms = new Date(completedAt).getTime() - new Date(startedAt).getTime();
  if (ms < 1000) return `${ms}ms`;
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return `${seconds}s`;
  return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}

export function GenerationJobDrawer({
  jobId,
  onClose,
  onRetry,
  onCancel,
  onNavigate,
  hasPrev = false,
  hasNext = false,
}: GenerationJobDrawerProps) {
  const navigate = useNavigate();
  const { data: job, isLoading } = useGenerationJobDetail(jobId);

  const displayJob: GenerationJob | null = job || null;

  return (
    <Sheet open={!!jobId} onOpenChange={(open) => { if (!open) onClose(); }}>
      <SheetContent
        side="right"
        className="w-full sm:max-w-lg flex flex-col p-0 gap-0"
        hideCloseButton
      >
        <SheetHeader className="sr-only">
          <SheetTitle>Generation Queue Detail</SheetTitle>
          <SheetDescription>View generation job details and progress.</SheetDescription>
        </SheetHeader>

        {isLoading ? (
          <div className="flex flex-col h-full">
            <div className="sticky top-0 z-10 shrink-0 border-b bg-background">
              <div className="flex items-center gap-2 px-6 pt-5 pb-2">
                <div className="flex items-center gap-0.5">
                  <div className="h-8 w-8 rounded bg-muted animate-pulse" />
                  <div className="h-8 w-8 rounded bg-muted animate-pulse" />
                </div>
                <div className="mx-auto h-5 w-32 rounded bg-muted animate-pulse" />
                <div className="h-8 w-8 rounded bg-muted animate-pulse" />
              </div>
              <div className="flex items-center justify-between px-6 pb-3">
                <div className="h-6 w-24 rounded bg-muted animate-pulse" />
                <div className="h-6 w-16 rounded bg-muted animate-pulse" />
              </div>
            </div>
            <div className="flex-1 px-6 py-4 space-y-4">
              <div className="h-4 w-full rounded bg-muted animate-pulse" />
              <div className="h-4 w-2/3 rounded bg-muted animate-pulse" />
              <div className="h-32 w-full mt-4 rounded bg-muted animate-pulse" />
            </div>
          </div>
        ) : !displayJob ? (
          <div className="flex flex-col items-center justify-center h-full gap-3 px-6 text-center">
            <p className="text-muted-foreground text-sm">Failed to load generation job.</p>
            <Button variant="outline" size="sm" onClick={onClose}>
              Close
            </Button>
          </div>
        ) : (
          <div className="flex flex-col h-full">
            {/* Standard Header Row 1 */}
            <div className="sticky top-0 z-10 shrink-0 border-b bg-background">
              <div className="flex items-center gap-2 px-6 pt-5 pb-2">
                <div className="flex items-center gap-0.5">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 w-8 p-0"
                    disabled={!hasPrev || !onNavigate}
                    onClick={() => hasPrev && onNavigate && onNavigate('prev')}
                    title="Previous record"
                  >
                    <ChevronUp className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 w-8 p-0"
                    disabled={!hasNext || !onNavigate}
                    onClick={() => hasNext && onNavigate && onNavigate('next')}
                    title="Next record"
                  >
                    <ChevronDown className="h-4 w-4" />
                  </Button>
                </div>

                <div className="mx-auto text-sm font-bold text-foreground">
                  Generation Queue Detail
                </div>

                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 w-8 p-0"
                  onClick={onClose}
                  aria-label="Close"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>

              {/* Standard Header Row 2 */}
              <div className="flex items-center justify-between px-6 pb-3">
                <div className="flex items-center gap-2 overflow-hidden">
                  {displayJob.ticketKey && (
                    <code className="shrink-0 rounded bg-muted px-2 py-0.5 text-xs font-mono font-semibold">
                      {displayJob.ticketKey}
                    </code>
                  )}
                  <span className="text-xs text-muted-foreground truncate max-w-[200px]">
                    {displayJob.status === 'processing' ? 'Processing...' : displayJob.status}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <StatusBadge status={displayJob.status} />
                </div>
              </div>

              {/* Title display */}
              <div className="px-6 pb-4">
                <p className="text-sm font-semibold leading-snug text-center text-foreground">
                  {displayJob.ticketSummary || 'Generation Job'}
                </p>
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto">
              <div className="px-6 py-4 space-y-1">
                {/* Section 1: Job Info */}
                <SectionHeader title="Job Info" />
                <InfoRow label="Ticket Key" value={displayJob.ticketKey || '—'} />
                <InfoRow label="Ticket Summary" value={displayJob.ticketSummary || '—'} />
                <InfoRow label="Queued At" value={formatDate(displayJob.queuedAt)} />
                <InfoRow label="Started At" value={formatDate(displayJob.startedAt)} />
                <InfoRow label="Completed At" value={formatDate(displayJob.completedAt)} />
                <InfoRow label="Duration" value={computeDuration(displayJob.startedAt, displayJob.completedAt)} />
                <InfoRow label="Retry Count" value={displayJob.retryCount || 0} />

                {/* Section 2: LLM Info */}
                <SectionHeader title="LLM Info" />
                <InfoRow label="Input Tokens" value={displayJob.inputTokens?.toLocaleString() || '0'} />
                <InfoRow label="Output Tokens" value={displayJob.outputTokens?.toLocaleString() || '0'} />
                <InfoRow label="Cost (€)" value={displayJob.estimatedCostEur ? `€${displayJob.estimatedCostEur.toFixed(4)}` : '€0.0000'} />

                {/* Section 3: Output */}
                {displayJob.status === 'completed' && (
                  <>
                    <SectionHeader title="Output" />
                    <InfoRow label="Test Cases Generated" value={displayJob.testCasesGenerated || 0} />
                    {displayJob.positiveCount > 0 && <InfoRow label="Positive" value={displayJob.positiveCount} />}
                    {displayJob.negativeCount > 0 && <InfoRow label="Negative" value={displayJob.negativeCount} />}
                    {displayJob.boundaryCount > 0 && <InfoRow label="Boundary" value={displayJob.boundaryCount} />}
                    {displayJob.edgeCaseCount > 0 && <InfoRow label="Edge Case" value={displayJob.edgeCaseCount} />}
                  </>
                )}

                {displayJob.uncoveredCriteria.length > 0 && (
                  <>
                    <SectionHeader title="Not covered" />
                    <p className="text-sm text-muted-foreground">
                      No test case covers these acceptance criteria:
                    </p>
                    <ul className="mt-1 list-disc space-y-1 pl-5 text-sm">
                      {displayJob.uncoveredCriteria.map((criterion) => (
                        <li key={criterion}>{criterion}</li>
                      ))}
                    </ul>
                  </>
                )}

                {displayJob.status === 'queued' && displayJob.errorMessage && (
                  <>
                    <SectionHeader title="Why it waits" />
                    <p className="text-sm">{displayJob.errorMessage}</p>
                  </>
                )}

                {/* Section 4: Error Log */}
                {displayJob.status === 'failed' && displayJob.errorMessage && (
                  <>
                    <SectionHeader title="Error Log" />
                    <div className="mt-1 rounded-md border border-destructive/30 bg-destructive/5 p-3 max-h-48 overflow-y-auto">
                      <pre className="text-xs text-destructive whitespace-pre-wrap break-words font-mono">
                        {displayJob.errorMessage}
                      </pre>
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="border-t px-6 py-4 shrink-0 flex items-center gap-2">
              {displayJob.status === 'failed' && (
                <Button size="sm" variant="outline" onClick={() => onRetry(displayJob.id)}>
                  <RotateCcw className="mr-1.5 h-3.5 w-3.5" /> Retry
                </Button>
              )}
              {displayJob.status === 'completed' && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    onClose();
                    navigate(`/test-cases${displayJob.ticketKey ? `?ticketKey=${displayJob.ticketKey}` : ''}`);
                  }}
                >
                  <ExternalLink className="mr-1.5 h-3.5 w-3.5" /> View Test Cases
                </Button>
              )}
              {(displayJob.status === 'queued' || displayJob.status === 'processing') && (
                <Button size="sm" variant="outline" onClick={() => onCancel(displayJob.id)}>
                  <Square className="mr-1.5 h-3.5 w-3.5" /> Cancel
                </Button>
              )}
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
