import { Card, CardContent } from '@/components/ui/card';
import { DollarSign, Zap, Activity, Clock, ShieldCheck, Target } from 'lucide-react';
import type { TokenUsageSummaryDto } from '@/types/token-usage.types';

interface SummaryCardsProps {
  summary: TokenUsageSummaryDto | null;
  isLoading?: boolean;
}

export function SummaryCards({ summary, isLoading }: SummaryCardsProps) {
  if (isLoading || !summary) {
    return (
      <div className="grid gap-4 md:grid-cols-3 lg:grid-cols-6 mb-6">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <Card key={i}>
            <CardContent className="pt-6">
              <div className="h-16 bg-muted animate-pulse rounded" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  return (
    <div className="grid gap-4 md:grid-cols-3 lg:grid-cols-6 mb-6">
      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-col">
            <p className="text-sm text-muted-foreground">Total Cost</p>
            <div className="flex items-center justify-between mt-1">
              <p className="text-xl font-bold">€{summary.totalCost.toFixed(2)}</p>
              <DollarSign className="w-5 h-5 text-blue-500" />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-col">
            <p className="text-sm text-muted-foreground">Total Tokens</p>
            <div className="flex items-center justify-between mt-1">
              <p className="text-xl font-bold">{(summary.totalTokens / 1000).toFixed(1)}K</p>
              <Zap className="w-5 h-5 text-yellow-500" />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-col">
            <p className="text-sm text-muted-foreground">Total Calls</p>
            <div className="flex items-center justify-between mt-1">
              <p className="text-xl font-bold">{summary.totalCalls.toLocaleString()}</p>
              <Activity className="w-5 h-5 text-green-500" />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-col">
            <p className="text-sm text-muted-foreground">Avg Latency</p>
            <div className="flex items-center justify-between mt-1">
              <p className="text-xl font-bold">{summary.avgLatencyMs.toFixed(0)}ms</p>
              <Clock className="w-5 h-5 text-purple-500" />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="border-green-200 bg-green-50/50 dark:bg-green-900/10">
        <CardContent className="pt-6">
          <div className="flex flex-col">
            <p className="text-sm text-muted-foreground">Tokens Saved</p>
            <div className="flex items-center justify-between mt-1">
              <p className="text-xl font-bold text-green-700 dark:text-green-400">
                {(summary.totalTokensSaved / 1000).toFixed(1)}K
              </p>
              <ShieldCheck className="w-5 h-5 text-green-500" />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="border-blue-200 bg-blue-50/50 dark:bg-blue-900/10">
        <CardContent className="pt-6">
          <div className="flex flex-col">
            <p className="text-sm text-muted-foreground">Hit Rate</p>
            <div className="flex items-center justify-between mt-1">
              <p className="text-xl font-bold text-blue-700 dark:text-blue-400">
                {summary.cacheHitRate.toFixed(1)}%
              </p>
              <Target className="w-5 h-5 text-blue-500" />
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
