import { Skeleton } from '@/components/ui/skeleton';
import { Layers, CheckCircle2, Loader2, Wallet } from 'lucide-react';
import type { GenerationQueueStats } from '@/types/generation.types';
import type { ComponentType } from 'react';
import { cn } from '@/utils/cn';

interface GenerationQueueStatsBarProps {
  stats?: GenerationQueueStats;
  isLoading: boolean;
}

/** Matches the JiraStatCard visual style for cross-page consistency */
function StatCard({
  icon: Icon,
  label,
  value,
  accent = 'blue',
  isLoading,
}: {
  icon: ComponentType<{ className?: string }>;
  label: string;
  value: string | number;
  accent?: 'blue' | 'green' | 'amber' | 'gray';
  isLoading: boolean;
}) {
  const palette: Record<string, { border: string; iconBg: string; iconText: string }> = {
    blue:  { border: 'border-blue-200',    iconBg: 'bg-blue-50',    iconText: 'text-blue-600' },
    green: { border: 'border-emerald-200', iconBg: 'bg-emerald-50', iconText: 'text-emerald-600' },
    amber: { border: 'border-amber-200',   iconBg: 'bg-amber-50',   iconText: 'text-amber-600' },
    gray:  { border: 'border-slate-200',   iconBg: 'bg-slate-50',   iconText: 'text-slate-600' },
  };
  const tone = palette[accent] || palette.blue;

  return (
    <div className={cn('bg-card border rounded-xl p-4 shadow-sm', tone.border)}>
      <div className="flex items-start gap-3">
        <div className={cn('p-2.5 rounded-lg flex-shrink-0', tone.iconBg)}>
          <Icon className={cn('h-4 w-4', tone.iconText)} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-0.5">{label}</p>
          {isLoading ? (
            <Skeleton className="mt-1 h-7 w-16" />
          ) : (
            <p className="text-xl font-bold text-foreground">{value}</p>
          )}
        </div>
      </div>
    </div>
  );
}

export function GenerationQueueStatsBar({ stats, isLoading }: GenerationQueueStatsBarProps) {
  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      <StatCard
        icon={Layers}
        label="Total Jobs"
        value={stats?.totalJobs ?? 0}
        accent="blue"
        isLoading={isLoading}
      />
      <StatCard
        icon={CheckCircle2}
        label="Success Rate"
        value={stats ? `${stats.successRate}%` : '0%'}
        accent="green"
        isLoading={isLoading}
      />
      <StatCard
        icon={Loader2}
        label="Active Jobs"
        value={stats?.activeJobs ?? 0}
        accent="amber"
        isLoading={isLoading}
      />
      <StatCard
        icon={Wallet}
        label="Total Cost (€)"
        value={stats ? `€${stats.totalCost.toFixed(4)}` : '€0.0000'}
        accent="gray"
        isLoading={isLoading}
      />
    </div>
  );
}
