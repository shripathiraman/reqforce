import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/utils/cn';
import {
  TrendingUp,
  TrendingDown,
  Minus,
  Ticket,
  FlaskConical,
  CheckCircle2,
  Wallet,
  Layers,
  Clock,
  Info,
} from 'lucide-react';
import type { ReactNode } from 'react';
import type { KpiSummary } from '@/types/dashboard.types';
import { formatTimeSaved } from '@/utils/timeSaved';

interface StatsCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon?: ReactNode;
  iconBg?: string;
  trend?: 'up' | 'down' | 'neutral';
  trendValue?: string;
  tooltip?: string;
}

function StatsCard({ title, value, subtitle, icon, iconBg, trend, trendValue, tooltip }: StatsCardProps) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-start justify-between">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{title}</p>
              {tooltip && (
                <TooltipProvider delayDuration={200}>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Info className="h-3 w-3 text-muted-foreground/60 hover:text-muted-foreground cursor-help shrink-0" />
                    </TooltipTrigger>
                    <TooltipContent side="top" className="max-w-[220px] text-center">
                      {tooltip}
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              )}
            </div>
            <p className="mt-1 text-2xl font-bold tracking-tight">{value}</p>
            <div className="mt-1 flex items-center gap-1.5">
              {trend && trendValue && (
                <span
                  className={cn(
                    'inline-flex items-center text-xs font-medium',
                    trend === 'up' && 'text-emerald-600',
                    trend === 'down' && 'text-red-600',
                    trend === 'neutral' && 'text-muted-foreground'
                  )}
                >
                  {trend === 'up' ? <TrendingUp className="mr-0.5 h-3 w-3" /> :
                   trend === 'down' ? <TrendingDown className="mr-0.5 h-3 w-3" /> :
                   <Minus className="mr-0.5 h-3 w-3" />}
                  {trendValue}
                </span>
              )}
              {subtitle && <span className="text-xs text-muted-foreground truncate">{subtitle}</span>}
            </div>
          </div>
          {icon && (
            <div className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-lg', iconBg || 'bg-primary/10 text-primary')}>
              {icon}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function PipelineMiniBar({ pipeline }: { pipeline: KpiSummary['pipeline'] }) {
  const total = pipeline.queued + pipeline.processing + pipeline.completed + pipeline.failed;

  const pct = (v: number) => `${Math.round((v / total) * 100)}%`;

  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-start justify-between">
          <div className="flex-1">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Pipeline</p>
            <p className="mt-1 text-2xl font-bold tracking-tight">{total}</p>
            <div className="mt-2 flex h-1.5 w-full overflow-hidden rounded-full bg-muted">
              {total > 0 && pipeline.completed > 0 && <div className="bg-emerald-500" style={{ width: pct(pipeline.completed) }} />}
              {total > 0 && pipeline.processing > 0 && <div className="bg-blue-500" style={{ width: pct(pipeline.processing) }} />}
              {total > 0 && pipeline.queued > 0 && <div className="bg-amber-500" style={{ width: pct(pipeline.queued) }} />}
              {total > 0 && pipeline.failed > 0 && <div className="bg-red-500" style={{ width: pct(pipeline.failed) }} />}
            </div>
            <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] text-muted-foreground">
              <span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />{pipeline.completed} done</span>
              <span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-blue-500" />{pipeline.processing} active</span>
              {pipeline.queued > 0 && <span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-amber-500" />{pipeline.queued} queued</span>}
              {pipeline.failed > 0 && <span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-red-500" />{pipeline.failed} failed</span>}
            </div>
          </div>
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-500/10 text-blue-500">
            <Layers className="h-4 w-4" />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

interface StatsCardsProps {
  summary: KpiSummary | null | undefined;
  isLoading?: boolean;
}

export function StatsCards({ summary, isLoading }: StatsCardsProps) {
  if (isLoading || !summary) {
    return (
      <div className="grid gap-3 grid-cols-1 md:grid-cols-3 xl:grid-cols-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <Card key={i}>
            <CardContent className="p-4">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="mt-2 h-7 w-14" />
              <Skeleton className="mt-2 h-3 w-28" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  const budget = summary.budget ?? {
    spent: summary.budgetUsage?.spent ?? 0,
    monthlyLimit: summary.budgetUsage?.limit ?? 0,
    percentage: summary.budgetUsage?.percentUsed ?? 0,
    alertThreshold: 80,
    currency: summary.budgetUsage?.currency ?? 'EUR',
  };
  const budgetPct = budget.percentage;

  const timeSaved = formatTimeSaved(summary.testCasesGenerated.total);
  const pipeline = summary.pipeline ?? {
    queued: 0,
    processing: 0,
    completed: 0,
    failed: 0,
  };

  return (
    <div className="grid gap-3 grid-cols-1 md:grid-cols-3 xl:grid-cols-6">
      <StatsCard
        title="Tickets"
        value={summary.ticketsFetched.total}
        icon={<Ticket className="h-4 w-4" />}
        iconBg="bg-sky-500/10 text-sky-500"
        trend="up"
        trendValue={`+${summary.ticketsFetched.thisWeek} this week`}
      />
      <StatsCard
        title="Test Cases"
        value={summary.testCasesGenerated.total}
        icon={<FlaskConical className="h-4 w-4" />}
        iconBg="bg-violet-500/10 text-violet-500"
        subtitle={`${summary.testCasesGenerated.pendingReview} pending review`}
        trend={summary.testCasesGenerated.pendingReview > 0 ? 'neutral' : 'up'}
        trendValue={summary.testCasesGenerated.pendingReview > 0 ? `${summary.testCasesGenerated.pendingReview} to review` : undefined}
      />
      <StatsCard
        title="Approval Rate"
        value={`${summary.approvalRate.percentApproved}%`}
        icon={<CheckCircle2 className="h-4 w-4" />}
        iconBg={summary.approvalRate.percentApproved >= 70 ? 'bg-emerald-500/10 text-emerald-500' : 'bg-red-500/10 text-red-500'}
        trend={summary.approvalRate.percentApproved >= 70 ? 'up' : 'down'}
        trendValue={`${summary.approvalRate.approved}/${summary.approvalRate.approved + summary.approvalRate.rejected} approved`}
      />
      <StatsCard
        title="Budget"
        value={`\u20AC${budget.spent.toFixed(2)}`}
        icon={<Wallet className="h-4 w-4" />}
        iconBg={budgetPct > 80 ? 'bg-red-500/10 text-red-500' : budgetPct > 50 ? 'bg-amber-500/10 text-amber-500' : 'bg-emerald-500/10 text-emerald-500'}
        trend={budgetPct > 80 ? 'down' : 'neutral'}
        trendValue={`${budgetPct.toFixed(0)}% of \u20AC${budget.monthlyLimit}`}
      />
      <StatsCard
        title="Time Saved"
        value={timeSaved.display}
        subtitle={timeSaved.subLabel}
        icon={<Clock className="h-4 w-4" />}
        iconBg="bg-purple-500/10 text-purple-500"
        tooltip="Estimated time saved vs. manual test case authoring. Based on industry average of 30 minutes per test case."
      />
      <PipelineMiniBar pipeline={pipeline} />
    </div>
  );
}
