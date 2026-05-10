import { useState } from 'react';
import { formatDistanceToNow, format } from 'date-fns';
import {
  ClipboardCheck,
  Clock,
  CheckCircle2,
  XCircle,
  MessageSquareDiff,
  Loader2,
  ChevronDown,
  ChevronUp,
  AlertCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { PageContainer } from '@/components/shared/PageContainer';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/utils/cn';
import { useMyHitlTasks, useAllHitlTasks, useHitlStats, useSubmitHitlDecision } from '@/hooks/useHitl';
import { WorkflowStatusPanel } from '@/components/workflow/WorkflowStatusPanel';
import { useAuth } from '@/providers/AuthProvider';
import type { HitlReview, HitlDecision, HitlStatus } from '@/types/hitl.types';

// ─── Helpers ────────────────────────────────────────────────────────────────

function statusBadge(status: HitlStatus) {
  const map: Record<HitlStatus, { label: string; className: string }> = {
    pending: { label: 'Pending', className: 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400' },
    resolved: { label: 'Resolved', className: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400' },
    expired: { label: 'Expired', className: 'bg-muted text-muted-foreground' },
  };
  const { label, className } = map[status];
  return <Badge className={cn('text-xs font-medium', className)}>{label}</Badge>;
}

function scoreBadge(score: number | null) {
  if (score === null) return <span className="text-muted-foreground text-sm">—</span>;
  const color =
    score >= 80 ? 'text-emerald-600' : score >= 60 ? 'text-amber-600' : 'text-destructive';
  return <span className={cn('text-sm font-semibold', color)}>{score.toFixed(0)}%</span>;
}

// ─── Stat card ───────────────────────────────────────────────────────────────

function StatCard({ label, value, icon: Icon }: { label: string; value: number | string; icon: React.ElementType }) {
  return (
    <Card>
      <CardContent className="flex items-center gap-3 pt-5 pb-4">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10">
          <Icon className="h-4 w-4 text-primary" />
        </div>
        <div>
          <p className="text-xl font-bold">{value}</p>
          <p className="text-xs text-muted-foreground">{label}</p>
        </div>
      </CardContent>
    </Card>
  );
}

// ─── Review row ─────────────────────────────────────────────────────────────

function ReviewRow({ review }: { review: HitlReview }) {
  const [expanded, setExpanded] = useState(false);
  const [decision, setDecision] = useState<HitlDecision | ''>('');
  const [reason, setReason] = useState('');
  const { mutate: submitDecision, isPending } = useSubmitHitlDecision();

  const canDecide = review.status === 'pending';

  function handleSubmit() {
    if (!decision) {
      toast.error('Please select a decision');
      return;
    }
    submitDecision(
      { hitlReviewId: review.id, dto: { decision, reason: reason.trim() || undefined } },
      {
        onSuccess: () => {
          toast.success('Decision submitted');
          setExpanded(false);
          setDecision('');
          setReason('');
        },
        onError: () => toast.error('Failed to submit decision'),
      },
    );
  }

  const snapshot = review.requirementSnapshot as Record<string, string> | null;

  return (
    <div className="rounded-lg border border-border bg-card">
      {/* Header row */}
      <button
        type="button"
        className="flex w-full items-center gap-3 px-4 py-3 text-left"
        onClick={() => setExpanded((v) => !v)}
      >
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-medium text-sm truncate">
              {snapshot?.title ?? review.jiraTicketId}
            </span>
            {statusBadge(review.status)}
          </div>
          <div className="flex items-center gap-3 mt-0.5 text-xs text-muted-foreground">
            <span>Score: {scoreBadge(review.initialScore)}</span>
            <span>·</span>
            <span>
              {review.expiresAt
                ? `Expires ${formatDistanceToNow(new Date(review.expiresAt), { addSuffix: true })}`
                : 'No expiry'}
            </span>
            <span>·</span>
            <span>{format(new Date(review.createdAt), 'MMM d, HH:mm')}</span>
          </div>
        </div>
        {expanded ? (
          <ChevronUp className="h-4 w-4 shrink-0 text-muted-foreground" />
        ) : (
          <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
        )}
      </button>

      {/* Expanded detail */}
      {expanded && (
        <div className="border-t border-border px-4 py-4 space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Requirement snapshot */}
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Requirement
              </p>
              {snapshot ? (
                <div className="space-y-1 text-sm">
                  {snapshot.description && (
                    <p className="text-foreground leading-relaxed">{snapshot.description}</p>
                  )}
                  {snapshot.acceptanceCriteria && (
                    <>
                      <p className="mt-2 font-medium text-xs text-muted-foreground uppercase tracking-wider">
                        Acceptance Criteria
                      </p>
                      <p className="text-foreground leading-relaxed">{snapshot.acceptanceCriteria}</p>
                    </>
                  )}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No snapshot available</p>
              )}
            </div>

            {/* Workflow status */}
            <div>
              <WorkflowStatusPanel workflowStateId={review.workflowStateId} />
            </div>
          </div>

          {/* Decision panel */}
          {canDecide && (
            <>
              <Separator />
              <div className="space-y-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Your Decision
                </p>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                  <div className="w-full sm:w-52">
                    <Label htmlFor={`decision-${review.id}`} className="sr-only">
                      Decision
                    </Label>
                    <Select value={decision} onValueChange={(v) => setDecision(v as HitlDecision)}>
                      <SelectTrigger id={`decision-${review.id}`}>
                        <SelectValue placeholder="Select decision…" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="approved">
                          <span className="flex items-center gap-2">
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> Approve
                          </span>
                        </SelectItem>
                        <SelectItem value="rejected">
                          <span className="flex items-center gap-2">
                            <XCircle className="h-3.5 w-3.5 text-destructive" /> Reject
                          </span>
                        </SelectItem>
                        <SelectItem value="requested_changes">
                          <span className="flex items-center gap-2">
                            <MessageSquareDiff className="h-3.5 w-3.5 text-amber-500" /> Request Changes
                          </span>
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <Textarea
                    className="flex-1 min-h-[72px] resize-none text-sm"
                    placeholder="Add a reason or comment (optional)"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                  <Button
                    onClick={handleSubmit}
                    disabled={isPending || !decision}
                    className="shrink-0"
                  >
                    {isPending && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
                    Submit
                  </Button>
                </div>
              </div>
            </>
          )}

          {/* Resolved decision summary */}
          {review.status === 'resolved' && review.decision && (
            <div className="rounded-md border border-border bg-muted/30 px-3 py-2 text-sm">
              <span className="font-medium capitalize">{review.decision.replace('_', ' ')}</span>
              {review.decisionReason && (
                <span className="text-muted-foreground"> — {review.decisionReason}</span>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Page ────────────────────────────────────────────────────────────────────

export function HITLWorkbenchPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin' || user?.role === 'qa_lead';

  const [view, setView] = useState<'mine' | 'all'>('mine');
  const [statusFilter, setStatusFilter] = useState<HitlStatus | 'all'>('all');

  const myTasksQuery = useMyHitlTasks();
  const allTasksQuery = useAllHitlTasks(statusFilter === 'all' ? undefined : statusFilter);
  const statsQuery = useHitlStats();

  const activeQuery = view === 'mine' ? myTasksQuery : allTasksQuery;
  const reviews = activeQuery.data ?? [];

  return (
    <PageContainer title="HITL Workbench" description="Review and resolve human-in-the-loop workflow tasks">
      {/* Stats */}
      {isAdmin && statsQuery.data && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 mb-6">
          <StatCard label="Pending" value={statsQuery.data.pending} icon={Clock} />
          <StatCard label="Resolved" value={statsQuery.data.resolved} icon={CheckCircle2} />
          <StatCard label="Expired" value={statsQuery.data.expired} icon={XCircle} />
          <StatCard
            label="Avg Resolution"
            value={`${statsQuery.data.avgResolutionHours}h`}
            icon={ClipboardCheck}
          />
        </div>
      )}

      {/* Toolbar */}
      <div className="flex items-center gap-3 mb-4 flex-wrap">
        {isAdmin && (
          <div className="flex rounded-md border border-border overflow-hidden text-sm">
            <button
              className={cn(
                'px-3 py-1.5 transition-colors',
                view === 'mine'
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-card text-muted-foreground hover:bg-accent',
              )}
              onClick={() => setView('mine')}
            >
              My Tasks
            </button>
            <button
              className={cn(
                'px-3 py-1.5 transition-colors',
                view === 'all'
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-card text-muted-foreground hover:bg-accent',
              )}
              onClick={() => setView('all')}
            >
              All Tasks
            </button>
          </div>
        )}

        {view === 'all' && (
          <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as HitlStatus | 'all')}>
            <SelectTrigger className="w-36">
              <SelectValue placeholder="All statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All</SelectItem>
              <SelectItem value="pending">Pending</SelectItem>
              <SelectItem value="resolved">Resolved</SelectItem>
              <SelectItem value="expired">Expired</SelectItem>
            </SelectContent>
          </Select>
        )}

        <span className="ml-auto text-sm text-muted-foreground">
          {reviews.length} task{reviews.length !== 1 ? 's' : ''}
        </span>
      </div>

      {/* Content */}
      {activeQuery.isLoading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : activeQuery.isError ? (
        <div className="flex flex-col items-center gap-2 py-16 text-destructive">
          <AlertCircle className="h-6 w-6" />
          <p className="text-sm">Failed to load tasks</p>
        </div>
      ) : reviews.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-16 text-muted-foreground">
          <ClipboardCheck className="h-8 w-8 opacity-40" />
          <p className="text-sm">No review tasks found</p>
        </div>
      ) : (
        <div className="space-y-2">
          {reviews.map((review) => (
            <ReviewRow key={review.id} review={review} />
          ))}
        </div>
      )}
    </PageContainer>
  );
}
