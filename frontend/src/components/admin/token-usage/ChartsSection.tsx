import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ResponsiveContainer, PieChart, Pie, Cell, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from 'recharts';
import type { TokenUsageSummaryDto } from '@/types/token-usage.types';
import { formatActionType } from '@/utils/action-type';

interface ChartsSectionProps {
  summary: TokenUsageSummaryDto | null;
  isLoading?: boolean;
}

const COLORS: Record<string, string> = {
  parsing: '#8b5cf6',
  requirement_scoring: '#a78bfa',
  generation: '#3b82f6',
  test_case_evaluation: '#06b6d4',
  coverage_analysis: '#06b6d4',
  chatbot_query: '#10b981',
  chatbot_action: '#10b981',
  chatbot_jira: '#10b981',
};

export function ChartsSection({ summary, isLoading }: ChartsSectionProps) {
  if (isLoading || !summary) {
    return (
      <div className="grid gap-6 lg:grid-cols-2 mb-6">
        <Card>
          <CardContent className="pt-6">
            <div className="h-64 bg-muted animate-pulse rounded" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="h-64 bg-muted animate-pulse rounded" />
          </CardContent>
        </Card>
      </div>
    );
  }

  const toNumber = (value: unknown): number => {
    const num = Number(value);
    return Number.isFinite(num) ? num : 0;
  };

  const byActionTypeEntries = Array.isArray(summary.byActionType)
    ? summary.byActionType.map((item: any) => [item.actionType, item] as const)
    : Object.entries(summary.byActionType ?? {});

  const donutData = byActionTypeEntries.map(([actionType, item]) => ({
    name: formatActionType(String(actionType)),
    value: toNumber((item as { cost?: unknown; totalCost?: unknown })?.cost ?? (item as { totalCost?: unknown })?.totalCost),
    actionType: String(actionType),
  }));

  const lineData = (summary.dailyCost ?? []).map((item) => ({
    date: new Date(item.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
    cost: toNumber((item as { cost?: unknown; totalCost?: unknown }).cost ?? (item as { totalCost?: unknown }).totalCost),
  }));

  return (
    <div className="grid gap-6 lg:grid-cols-2 mb-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Cost by Action Type</CardTitle>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={250}>
            <PieChart>
              <Pie
                data={donutData}
                cx="50%"
                cy="50%"
                innerRadius={60}
                outerRadius={100}
                paddingAngle={2}
                dataKey="value"
              >
                {donutData.map((entry) => (
                  <Cell
                    key={`${entry.name}-cell`}
                    fill={COLORS[entry.actionType] || '#999'}
                  />
                ))}
              </Pie>
              <Tooltip formatter={(value) => `€${value}`} />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Daily Cost Trend</CardTitle>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={250}>
            <LineChart data={lineData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="date" />
              <YAxis />
              <Tooltip formatter={(value) => `€${value}`} />
              <Line
                type="monotone"
                dataKey="cost"
                stroke="#3b82f6"
                strokeWidth={2}
                dot={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>
    </div>
  );
}
