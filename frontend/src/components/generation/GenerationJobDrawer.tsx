import { DrawerHeader } from '@/components/shared/DrawerHeader';
import { format } from 'date-fns';
import { RotateCcw, Square, ExternalLink } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import {
  Sheet,
  SheetContent,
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
  /** Where the open item stands in the list, counted from 1 */
  position?: number;
  total?: number;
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
  position = 0,
  total = 0,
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
        <DrawerHeader
          title="Generation Queue Detail"
          description="View generation job details and progress."
          hideDescription
          steps={
          onNavigate && {
            noun: 'job',
            name: displayJob?.ticketSummary ?? undefined,
            position,
            total,
            onStep: (direction) => onNavigate(direction === 1 ? 'next' : 'prev'),
          }
        }
        >
          {displayJob && (
            <>
              <div className="flex items-center justify-between px-4 pb-3 sm:px-6">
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
              <p className="px-4 pb-4 text-center text-sm font-semibold leading-snug text-foreground sm:px-6">
                {displayJob.ticketSummary || 'Generation Job'}
              </p>
            </>
          )}
        </DrawerHeader>

        {isLoading ? (
          <div className="flex flex-col flex-1">
            <div className="flex-1 px-6 py-4 space-y-4">
              <div className="h-4 w-full rounded bg-muted animate-pulse" />
              <div className="h-4 w-2/3 rounded bg-muted animate-pulse" />
              <div className="h-32 w-full mt-4 rounded bg-muted animate-pulse" />
            </div>
          </div>
        ) : !displayJob ? (
          <div className="flex flex-col items-center justify-center flex-1 gap-3 px-6 text-center">
            <p className="text-muted-foreground text-sm">Failed to load generation job.</p>
            <Button variant="outline" size="sm" onClick={onClose}>
              Close
            </Button>
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col">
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
