import { useId, useState } from 'react';
import { formatDistanceToNow, format } from 'date-fns';
import {
  ClipboardCheck,
  Clock,
  CheckCircle2,
  XCircle,
  Loader2,
  ChevronDown,
  ChevronUp,
  AlertCircle,
} from 'lucide-react';
import { PageContainer } from '@/components/shared/PageContainer';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/utils/cn';
import { useMyHitlTasks, useAllHitlTasks, useHitlStats } from '@/hooks/useHitl';
import { ReviewDecisionForm } from '@/components/shared/ReviewDecisionForm';
import { useAuth } from '@/providers/AuthProvider';
import type { HitlReview, HitlDecision, HitlStatus } from '@/types/hitl.types';
import { AcceptanceCriteria } from '@/components/shared/AcceptanceCriteria';

// ─── Helpers ────────────────────────────────────────────────────────────────

const DECISIONS: Record<HitlDecision, string> = {
  approved: 'Approved',
  rejected: 'Rejected',
  requested_changes: 'Changes requested',
};

function statusBadge(status: HitlStatus) {
  const map: Record<HitlStatus, { label: string; className: string }> = {
    pending: { label: 'Pending', className: 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400' },
    resolved: { label: 'Resolved', className: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400' },
    expired: { label: 'Expired', className: 'bg-muted text-foreground' },
  };
  const { label, className } = map[status];
  return <Badge className={cn('text-xs font-medium', className)}>{label}</Badge>;
}

function scoreBadge(score: number | null) {
  if (score === null) return <span>none</span>;
  const color =
    score >= 80
      ? 'text-emerald-700 dark:text-emerald-400'
      : score >= 60
        ? 'text-amber-800 dark:text-amber-400'
        : 'text-red-700 dark:text-red-400';
  return <span className={cn('font-semibold', color)}>{score.toFixed(0)}%</span>;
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

function SnapshotPart({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <h3 className="text-xs font-semibold text-muted-foreground">{title}</h3>
      <div className="text-sm leading-relaxed text-foreground">{children}</div>
    </div>
  );
}

function List({ items }: { items: string[] }) {
  return (
    <ul className="list-disc space-y-1 pl-5">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}

function ReviewRow({ review }: { review: HitlReview }) {
  const [expanded, setExpanded] = useState(false);
  const details = useId();
  const snapshot = review.requirementSnapshot ?? {};
  const name = snapshot.ticketKey ?? snapshot.title ?? review.jiraTicketId;
  const criteria = [snapshot.acceptanceCriteria ?? []].flat();
  const Chevron = expanded ? ChevronUp : ChevronDown;

  return (
    <li className="rounded-lg border border-border bg-card">
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={details}
        className="flex w-full items-center gap-3 rounded-lg px-4 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        onClick={() => setExpanded((value) => !value)}
      >
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            {snapshot.ticketKey && <span className="font-mono text-sm">{snapshot.ticketKey}</span>}
            <span className="min-w-0 break-words text-sm font-medium">{snapshot.title ?? name}</span>
            {statusBadge(review.status)}
          </span>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
            <span>Score: {scoreBadge(review.initialScore)}</span>
            {review.status === 'pending' && review.expiresAt && (
              <span>
                Due {formatDistanceToNow(new Date(review.expiresAt), { addSuffix: true })}
              </span>
            )}
            <span>Created {format(new Date(review.createdAt), 'MMM d, HH:mm')}</span>
          </span>
        </span>
        <Chevron className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </button>

      <div id={details} hidden={!expanded} className="space-y-4 border-t border-border px-4 py-4">
        {snapshot.reason && (
          <SnapshotPart title="Why a person decides">{snapshot.reason}</SnapshotPart>
        )}
        {snapshot.description && (
          <SnapshotPart title="Description">{snapshot.description}</SnapshotPart>
        )}
        {criteria.length > 0 && (
          <SnapshotPart title="Acceptance criteria">
            <AcceptanceCriteria items={criteria} marker="bullet" />
          </SnapshotPart>
        )}
        {!!snapshot.improvements?.length && (
          <SnapshotPart title="Suggested improvements">
            <List items={snapshot.improvements} />
          </SnapshotPart>
        )}
        {review.status === 'pending' && (
          <ReviewDecisionForm target={{ reviewId: review.id }} name={name} />
        )}
        {review.status === 'expired' && (
          <p className="text-sm text-muted-foreground">
            This review ended without a decision. If the ticket still waits for one, decide on the
            ticket itself on the Requirements page.
          </p>
        )}
        {review.decision && (
          <SnapshotPart title="Decision">
            {DECISIONS[review.decision]}
            {review.decisionReason && `: ${review.decisionReason}`}
          </SnapshotPart>
        )}
      </div>
    </li>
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
    <PageContainer title="Review Queue" description="Tickets whose score alone does not settle whether test cases are generated">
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
              type="button"
              aria-pressed={view === 'mine'}
              className={cn(
                'px-3 py-1.5 transition-colors',
                view === 'mine'
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-card text-muted-foreground hover:bg-accent',
              )}
              onClick={() => setView('mine')}
            >
              My reviews
            </button>
            <button
              type="button"
              aria-pressed={view === 'all'}
              className={cn(
                'px-3 py-1.5 transition-colors',
                view === 'all'
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-card text-muted-foreground hover:bg-accent',
              )}
              onClick={() => setView('all')}
            >
              All reviews
            </button>
          </div>
        )}

        {view === 'all' && (
          <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as HitlStatus | 'all')}>
            <SelectTrigger className="w-36" aria-label="Status">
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
          {reviews.length} review{reviews.length !== 1 ? 's' : ''}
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
          <p className="text-sm">The reviews could not be loaded</p>
        </div>
      ) : reviews.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-16 text-muted-foreground">
          <ClipboardCheck className="h-8 w-8 opacity-40" />
          <p className="text-sm">No ticket waits for {view === 'mine' ? 'your' : 'a'} review</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {reviews.map((review) => (
            <ReviewRow key={review.id} review={review} />
          ))}
        </ul>
      )}
    </PageContainer>
  );
}
