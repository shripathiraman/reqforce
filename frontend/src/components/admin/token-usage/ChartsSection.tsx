import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ResponsiveContainer, PieChart, Pie, Cell, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from 'recharts';
import type { TokenUsageSummaryDto } from '@/types/token-usage.types';
import { formatActionType } from '@/utils/action-type';

interface ChartsSectionProps {
  summary: TokenUsageSummaryDto | null;
  isLoading?: boolean;
}

const COLORS: Record<string, string> = {
  requirement_scoring: '#B191FF', // Light Purple
  parsing: '#8A4FFF',            // Purple
  generation: '#3B82F6',         // Blue
  test_case_evaluation: '#06B6D4', // Teal
  coverage_analysis: '#06B6D4',
  chatbot_query: '#10B981',
  chatbot_action: '#10B981',
  chatbot_jira: '#10B981',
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
        <CardContent className="flex flex-col md:flex-row items-center justify-center gap-12 py-2">
          <div className="flex flex-col gap-3 w-fit ml-4">
            {donutData.map((entry) => (
              <div key={entry.name} className="flex items-center gap-3">
                <div 
                  className="w-3.5 h-3.5 rounded-[2px] shrink-0" 
                  style={{ backgroundColor: COLORS[entry.actionType] || '#999' }} 
                />
                <span 
                  className="text-sm font-semibold"
                  style={{ color: COLORS[entry.actionType] || '#999', opacity: 0.9 }}
                >
                  {entry.name}
                </span>
              </div>
            ))}
          </div>
          <div className="w-full md:w-[220px] h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={donutData}
                  cx="50%"
                  cy="50%"
                  innerRadius={65}
                  outerRadius={95}
                  paddingAngle={8}
                  dataKey="value"
                  stroke="none"
                >
                  {donutData.map((entry) => (
                    <Cell
                      key={`${entry.name}-cell`}
                      fill={COLORS[entry.actionType] || '#999'}
                    />
                  ))}
                </Pie>
                <Tooltip 
                  formatter={(value) => `€${Number(value).toFixed(4)}`}
                  contentStyle={{ 
                    backgroundColor: 'rgba(255, 255, 255, 0.96)', 
                    borderRadius: '12px',
                    border: 'none',
                    boxShadow: '0 8px 16px rgba(0,0,0,0.1)',
                    padding: '8px 12px'
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Daily Cost Trend</CardTitle>
        </CardHeader>
        <CardContent className="py-2">
          <div className="h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={lineData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
                <XAxis 
                  dataKey="date" 
                  axisLine={false} 
                  tickLine={false} 
                  tick={{ fill: '#94a3b8', fontSize: 12 }} 
                  dy={10}
                />
                <YAxis 
                  axisLine={false} 
                  tickLine={false} 
                  tick={{ fill: '#94a3b8', fontSize: 12 }}
                />
                <Tooltip 
                  formatter={(value) => `€${Number(value).toFixed(4)}`}
                  contentStyle={{ 
                    backgroundColor: 'rgba(255, 255, 255, 0.96)', 
                    borderRadius: '12px',
                    border: 'none',
                    boxShadow: '0 8px 16px rgba(0,0,0,0.1)'
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="cost"
                  stroke="#3b82f6"
                  strokeWidth={3}
                  dot={{ r: 4, fill: '#3b82f6', strokeWidth: 2, stroke: '#fff' }}
                  activeDot={{ r: 6, strokeWidth: 0 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
