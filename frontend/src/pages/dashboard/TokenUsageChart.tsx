import { WidgetShell } from '@/components/ui/widget-shell';
import { EmptyState } from '@/components/ui/empty-state';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { BarChart3, Zap } from 'lucide-react';
import type { TokenUsageData } from '@/types/dashboard.types';

interface TokenUsageChartProps {
  data: TokenUsageData[];
  isLoading?: boolean;
  isError?: boolean;
  className?: string;
}

export function TokenUsageChart({ data, isLoading, isError, className }: TokenUsageChartProps) {
  return (
    <WidgetShell
      title="Token Usage Trend"
      icon={<BarChart3 className="h-4 w-4" />}
      isLoading={isLoading}
      isError={isError}
      errorMessage="Failed to load token usage data"
      className={className}
    >
      {data.length === 0 ? (
        <EmptyState
          icon={<Zap className="h-8 w-8" />}
          title="No token usage yet"
          description="Token usage will appear here once LLM calls are made."
        />
      ) : (
        <div className="flex-1 min-h-[260px]">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 5, right: 10, left: -10, bottom: 0 }}>
              <defs>
                <linearGradient id="inputGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="outputGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="hsl(var(--primary) / 0.5)" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="hsl(var(--primary) / 0.5)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" className="stroke-muted" vertical={false} />
              <XAxis
                dataKey="date"
                tick={{ fontSize: 11 }}
                className="text-muted-foreground"
                tickFormatter={(v: string) => {
                  const d = new Date(v);
                  return `${d.getMonth() + 1}/${d.getDate()}`;
                }}
              />
              <YAxis tick={{ fontSize: 11 }} className="text-muted-foreground" width={45} />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'hsl(var(--card))',
                  border: '1px solid hsl(var(--border))',
                  borderRadius: '8px',
                  fontSize: '12px',
                }}
                formatter={(value: number, name: string) => [
                  value.toLocaleString(),
                  name === 'inputTokens' ? 'Input' : 'Output',
                ]}
                labelFormatter={(label: string) => new Date(label).toLocaleDateString()}
              />
              <Area
                type="monotone"
                dataKey="inputTokens"
                name="inputTokens"
                stroke="hsl(var(--primary))"
                fill="url(#inputGrad)"
                strokeWidth={2}
              />
              <Area
                type="monotone"
                dataKey="outputTokens"
                name="outputTokens"
                stroke="hsl(var(--primary) / 0.5)"
                fill="url(#outputGrad)"
                strokeWidth={2}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </WidgetShell>
  );
}
