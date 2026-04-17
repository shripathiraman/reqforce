import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Layers, CheckCircle2, Loader2, Wallet } from 'lucide-react';
import type { GenerationQueueStats } from '@/types/generation.types';

interface GenerationQueueStatsBarProps {
  stats?: GenerationQueueStats;
  isLoading: boolean;
}

function StatCard({
  title,
  value,
  icon,
  iconBg,
  isLoading,
}: {
  title: string;
  value: string | number;
  icon: React.ReactNode;
  iconBg: string;
  isLoading: boolean;
}) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-start justify-between">
          <div className="flex-1 min-w-0">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{title}</p>
            {isLoading ? (
              <Skeleton className="mt-1 h-7 w-16" />
            ) : (
              <p className="mt-1 text-2xl font-bold tracking-tight">{value}</p>
            )}
          </div>
          <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${iconBg}`}>
            {icon}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export function GenerationQueueStatsBar({ stats, isLoading }: GenerationQueueStatsBarProps) {
  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      <StatCard
        title="Total Jobs"
        value={stats?.totalJobs ?? 0}
        icon={<Layers className="h-4 w-4" />}
        iconBg="bg-primary/10 text-primary"
        isLoading={isLoading}
      />
      <StatCard
        title="Success Rate"
        value={stats ? `${stats.successRate}%` : '0%'}
        icon={<CheckCircle2 className="h-4 w-4" />}
        iconBg="bg-emerald-500/10 text-emerald-600"
        isLoading={isLoading}
      />
      <StatCard
        title="Active Jobs"
        value={stats?.activeJobs ?? 0}
        icon={<Loader2 className="h-4 w-4" />}
        iconBg="bg-blue-500/10 text-blue-600"
        isLoading={isLoading}
      />
      <StatCard
        title="Total Cost (€)"
        value={stats ? `€${stats.totalCost.toFixed(4)}` : '€0.0000'}
        icon={<Wallet className="h-4 w-4" />}
        iconBg="bg-amber-500/10 text-amber-600"
        isLoading={isLoading}
      />
    </div>
  );
}
