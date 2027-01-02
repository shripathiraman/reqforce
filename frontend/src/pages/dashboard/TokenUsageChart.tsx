import { useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import {
  AlertTriangle,
  BarChart2,
  LineChart as LineChartIcon,
  SlidersHorizontal,
  ListFilter,
  Zap,
} from 'lucide-react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/utils/cn';
import type { TokenUsageData } from '@/types/dashboard.types';
import {
  TOKEN_METRICS,
  DEFAULT_VISIBLE_METRICS,
  normalizeTokenUsagePoint,
  getAvailableDimensions,
  filterTokenUsageData,
  groupTokenUsageData,
  calculateTotalTokens,
  formatAbbreviatedCount,
  formatUtcAxisTick,
  formatUtcTooltipLabel,
  type TokenMetricKey,
  type GroupByOption,
  type ChartTypeOption,
  type TokenUsageFilters,
} from './tokenUsageUtils';

interface TokenUsageChartProps {
  data: TokenUsageData[];
  isLoading?: boolean;
  isError?: boolean;
  className?: string;
}

interface TooltipPayloadItem {
  dataKey?: string | number;
  name?: string;
  value?: number | string;
  color?: string;
}

interface CustomTooltipProps {
  active?: boolean;
  label?: string;
  payload?: TooltipPayloadItem[];
  groupBy: GroupByOption;
}

function TokenUsageTooltip({ active, label, payload, groupBy }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }

  const formattedLabel =
    groupBy === 'model' ? String(label ?? '') : formatUtcTooltipLabel(String(label ?? ''));

  return (
    <div
      className="min-w-[200px] max-w-[280px] rounded-lg border border-border bg-popover p-3 text-xs text-popover-foreground shadow-lg"
      role="status"
      aria-live="polite"
    >
      <p className="mb-2 border-b border-border pb-1.5 font-medium text-foreground">
        {formattedLabel}
      </p>
      <ul className="space-y-1.5">
        {payload.map((entry) => {
          const metric = TOKEN_METRICS.find((m) => m.key === entry.dataKey);
          const color = metric?.color ?? entry.color ?? 'hsl(var(--primary))';
          const name = metric?.label ?? entry.name ?? String(entry.dataKey ?? '');
          const value = Number(entry.value ?? 0);

          return (
            <li key={String(entry.dataKey ?? name)} className="flex items-center justify-between gap-4">
              <span className="flex min-w-0 items-center gap-2 text-muted-foreground">
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: color }}
                  aria-hidden="true"
                />
                <span className="truncate">{name}</span>
              </span>
              <span className="shrink-0 font-medium tabular-nums text-foreground">
                {value.toLocaleString()}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener?.('change', update);
    return () => mq.removeEventListener?.('change', update);
  }, []);

  return reduced;
}

export function TokenUsageChart({ data, isLoading, isError, className }: TokenUsageChartProps) {
  const prefersReducedMotion = usePrefersReducedMotion();

  const [visibleMetrics, setVisibleMetrics] = useState<Set<TokenMetricKey>>(
    () => new Set(DEFAULT_VISIBLE_METRICS),
  );
  const [chartType, setChartType] = useState<ChartTypeOption>('line');
  const [groupBy, setGroupBy] = useState<GroupByOption>('none');
  const [filters, setFilters] = useState<TokenUsageFilters>({
    model: 'all',
    project: 'all',
    startDate: '',
    endDate: '',
  });

  const normalizedData = useMemo(() => data.map(normalizeTokenUsagePoint), [data]);
  const dimensions = useMemo(() => getAvailableDimensions(normalizedData), [normalizedData]);

  const effectiveGroupBy: GroupByOption =
    groupBy === 'model' && !dimensions.hasModel ? 'none' : groupBy;

  const filteredData = useMemo(
    () => filterTokenUsageData(normalizedData, filters),
    [normalizedData, filters],
  );

  const chartData = useMemo(
    () => groupTokenUsageData(filteredData, effectiveGroupBy),
    [filteredData, effectiveGroupBy],
  );

  const totalTokens = useMemo(() => calculateTotalTokens(filteredData), [filteredData]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filters.model && filters.model !== 'all') count += 1;
    if (filters.project && filters.project !== 'all') count += 1;
    if (filters.startDate) count += 1;
    if (filters.endDate) count += 1;
    return count;
  }, [filters]);

  const toggleMetric = (key: TokenMetricKey) => {
    setVisibleMetrics((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const resetFilters = () => {
    setFilters({ model: 'all', project: 'all', startDate: '', endDate: '' });
  };

  const selectAllMetrics = () => {
    setVisibleMetrics(new Set(DEFAULT_VISIBLE_METRICS));
  };

  const activeMetricDefs = TOKEN_METRICS.filter((m) => visibleMetrics.has(m.key));

  const formatXAxis = (value: string) =>
    effectiveGroupBy === 'model' ? value : formatUtcAxisTick(value);

  return (
    <Card className={cn('flex h-full flex-col', className)}>
      <CardHeader className="space-y-3 px-5 pb-3 pt-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-foreground">Usage</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">Total tokens</p>
            {isLoading ? (
              <Skeleton className="mt-1 h-8 w-36" />
            ) : (
              <p
                className="mt-0.5 text-2xl font-bold tracking-tight text-foreground tabular-nums sm:text-3xl"
                aria-label={`Total tokens: ${totalTokens.toLocaleString()}`}
              >
                {totalTokens.toLocaleString()}
              </p>
            )}
          </div>

          <div
            className="flex flex-wrap items-center gap-2"
            role="toolbar"
            aria-label="Usage chart controls"
          >
            {/* Filter Popover */}
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 gap-1.5 text-xs"
                  aria-label={`Filter usage${activeFilterCount > 0 ? `, ${activeFilterCount} active` : ''}`}
                >
                  <ListFilter className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Filter</span>
                  {activeFilterCount > 0 && (
                    <Badge variant="secondary" className="h-4 min-w-[18px] justify-center px-1 text-[10px]">
                      {activeFilterCount}
                    </Badge>
                  )}
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-72 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-foreground">Filters</span>
                  {activeFilterCount > 0 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-6 px-2 text-xs"
                      onClick={resetFilters}
                    >
                      Reset
                    </Button>
                  )}
                </div>

                <div className="space-y-1">
                  <label htmlFor="usage-filter-model" className="text-xs font-medium text-foreground">
                    Model
                  </label>
                  <select
                    id="usage-filter-model"
                    value={filters.model ?? 'all'}
                    disabled={!dimensions.hasModel}
                    onChange={(e) => setFilters((prev) => ({ ...prev, model: e.target.value }))}
                    className="flex h-8 w-full rounded-md border border-input bg-background px-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <option value="all">All models</option>
                    {dimensions.models.map((model) => (
                      <option key={model} value={model}>
                        {model}
                      </option>
                    ))}
                  </select>
                  {!dimensions.hasModel && (
                    <p className="text-[11px] text-muted-foreground">
                      Model breakdown is not returned by the current endpoint.
                    </p>
                  )}
                </div>

                <div className="space-y-1">
                  <label htmlFor="usage-filter-project" className="text-xs font-medium text-foreground">
                    Project
                  </label>
                  <select
                    id="usage-filter-project"
                    value={filters.project ?? 'all'}
                    disabled={!dimensions.hasProject}
                    onChange={(e) => setFilters((prev) => ({ ...prev, project: e.target.value }))}
                    className="flex h-8 w-full rounded-md border border-input bg-background px-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <option value="all">All projects</option>
                    {dimensions.projects.map((project) => (
                      <option key={project} value={project}>
                        {project}
                      </option>
                    ))}
                  </select>
                  {!dimensions.hasProject && (
                    <p className="text-[11px] text-muted-foreground">
                      Project breakdown is not returned by the current endpoint.
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label htmlFor="usage-filter-start" className="text-xs font-medium text-foreground">
                      From (UTC)
                    </label>
                    <input
                      id="usage-filter-start"
                      type="date"
                      value={filters.startDate ?? ''}
                      onChange={(e) => setFilters((prev) => ({ ...prev, startDate: e.target.value }))}
                      className="flex h-8 w-full rounded-md border border-input bg-background px-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="usage-filter-end" className="text-xs font-medium text-foreground">
                      To (UTC)
                    </label>
                    <input
                      id="usage-filter-end"
                      type="date"
                      value={filters.endDate ?? ''}
                      onChange={(e) => setFilters((prev) => ({ ...prev, endDate: e.target.value }))}
                      className="flex h-8 w-full rounded-md border border-input bg-background px-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>
                </div>
              </PopoverContent>
            </Popover>

            {/* Metrics Popover */}
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 gap-1.5 text-xs"
                  aria-label={`Metrics, ${visibleMetrics.size} of ${TOKEN_METRICS.length} visible`}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Metrics</span>
                  <Badge variant="secondary" className="h-4 min-w-[18px] justify-center px-1 text-[10px]">
                    {visibleMetrics.size}
                  </Badge>
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-64 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-foreground">Visible metrics</span>
                  {visibleMetrics.size < TOKEN_METRICS.length && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-6 px-2 text-xs"
                      onClick={selectAllMetrics}
                    >
                      Show all
                    </Button>
                  )}
                </div>
                <div className="space-y-2">
                  {TOKEN_METRICS.map((metric) => {
                    const checked = visibleMetrics.has(metric.key);
                    const id = `metric-toggle-${metric.key}`;
                    return (
                      <div key={metric.key} className="flex items-center gap-2">
                        <Checkbox
                          id={id}
                          checked={checked}
                          onCheckedChange={() => toggleMetric(metric.key)}
                        />
                        <label
                          htmlFor={id}
                          className="flex cursor-pointer items-center gap-2 text-xs text-foreground"
                        >
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-sm"
                            style={{ backgroundColor: metric.color }}
                            aria-hidden="true"
                          />
                          <span>{metric.label}</span>
                        </label>
                      </div>
                    );
                  })}
                </div>
              </PopoverContent>
            </Popover>

            {/* Group by */}
            <div className="flex items-center gap-1.5">
              <label htmlFor="usage-group-by" className="sr-only">
                Group by
              </label>
              <select
                id="usage-group-by"
                value={effectiveGroupBy}
                onChange={(e) => setGroupBy(e.target.value as GroupByOption)}
                className="h-8 rounded-md border border-input bg-background px-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              >
                <option value="none">Group: None</option>
                <option value="day">Group: Day</option>
                <option value="model" disabled={!dimensions.hasModel}>
                  Group: Model{!dimensions.hasModel ? ' (N/A)' : ''}
                </option>
              </select>
            </div>

            {/* Chart Type Toggle */}
            <div
              className="inline-flex rounded-md border border-input bg-background p-0.5"
              role="group"
              aria-label="Chart type"
            >
              <Button
                type="button"
                variant={chartType === 'line' ? 'secondary' : 'ghost'}
                size="sm"
                className="h-7 w-7 p-0"
                aria-label="Line chart"
                aria-pressed={chartType === 'line'}
                onClick={() => setChartType('line')}
              >
                <LineChartIcon className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
              <Button
                type="button"
                variant={chartType === 'bar' ? 'secondary' : 'ghost'}
                size="sm"
                className="h-7 w-7 p-0"
                aria-label="Bar chart"
                aria-pressed={chartType === 'bar'}
                onClick={() => setChartType('bar')}
              >
                <BarChart2 className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </div>
          </div>
        </div>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col gap-3 px-5 pb-4">
        {isLoading ? (
          <div className="space-y-3" aria-label="Loading usage chart" aria-busy="true">
            <Skeleton className="h-[240px] w-full" />
            <div className="flex flex-wrap gap-2">
              <Skeleton className="h-6 w-24" />
              <Skeleton className="h-6 w-32" />
              <Skeleton className="h-6 w-28" />
            </div>
          </div>
        ) : isError ? (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-6 text-sm text-destructive"
          >
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Failed to load token usage data.</span>
          </div>
        ) : chartData.length === 0 ? (
          <EmptyState
            icon={<Zap className="h-8 w-8" aria-hidden="true" />}
            title={activeFilterCount > 0 ? 'No matching usage data' : 'No token usage yet'}
            description={
              activeFilterCount > 0
                ? 'Try adjusting or clearing your active filters.'
                : 'Token usage will appear here once LLM calls are made.'
            }
            action={
              activeFilterCount > 0 ? (
                <Button type="button" variant="outline" size="sm" onClick={resetFilters}>
                  Clear filters
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            <div className="min-h-[260px] w-full flex-1" role="img" aria-label="Token usage trend chart">
              <ResponsiveContainer width="100%" height={260}>
                {chartType === 'line' ? (
                  <LineChart data={chartData} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="hsl(var(--border))"
                    />
                    <XAxis
                      dataKey="label"
                      tickFormatter={formatXAxis}
                      tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                      tickLine={false}
                      axisLine={{ stroke: 'hsl(var(--border))' }}
                      minTickGap={24}
                    />
                    <YAxis
                      tickFormatter={formatAbbreviatedCount}
                      tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                      tickLine={false}
                      axisLine={false}
                      width={48}
                    />
                    <Tooltip
                      cursor={{
                        stroke: 'hsl(var(--muted-foreground))',
                        strokeWidth: 1,
                        strokeDasharray: '4 4',
                      }}
                      wrapperStyle={{ zIndex: 20, pointerEvents: 'none' }}
                      content={<TokenUsageTooltip groupBy={effectiveGroupBy} />}
                    />
                    {activeMetricDefs.map((metric) => (
                      <Line
                        key={metric.key}
                        type="monotone"
                        dataKey={metric.key}
                        name={metric.label}
                        stroke={metric.color}
                        strokeWidth={2}
                        dot={false}
                        activeDot={{ r: 4, strokeWidth: 2, stroke: 'hsl(var(--card))' }}
                        isAnimationActive={!prefersReducedMotion}
                      />
                    ))}
                  </LineChart>
                ) : (
                  <BarChart data={chartData} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="hsl(var(--border))"
                    />
                    <XAxis
                      dataKey="label"
                      tickFormatter={formatXAxis}
                      tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                      tickLine={false}
                      axisLine={{ stroke: 'hsl(var(--border))' }}
                      minTickGap={24}
                    />
                    <YAxis
                      tickFormatter={formatAbbreviatedCount}
                      tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                      tickLine={false}
                      axisLine={false}
                      width={48}
                    />
                    <Tooltip
                      cursor={{ fill: 'hsl(var(--muted))', fillOpacity: 0.45 }}
                      wrapperStyle={{ zIndex: 20, pointerEvents: 'none' }}
                      content={<TokenUsageTooltip groupBy={effectiveGroupBy} />}
                    />
                    {activeMetricDefs.map((metric) => (
                      <Bar
                        key={metric.key}
                        dataKey={metric.key}
                        name={metric.label}
                        fill={metric.color}
                        radius={[3, 3, 0, 0]}
                        maxBarSize={28}
                        isAnimationActive={!prefersReducedMotion}
                      />
                    ))}
                  </BarChart>
                )}
              </ResponsiveContainer>
            </div>

            {/* Interactive Wrapping Legend */}
            <div
              className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-border pt-2.5"
              role="group"
              aria-label="Toggle metric series"
            >
              {TOKEN_METRICS.map((metric) => {
                const isVisible = visibleMetrics.has(metric.key);
                return (
                  <button
                    key={metric.key}
                    type="button"
                    aria-pressed={isVisible}
                    onClick={() => toggleMetric(metric.key)}
                    className={cn(
                      'inline-flex min-h-[26px] items-center gap-1.5 rounded-md px-1.5 py-0.5 text-xs transition-opacity focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-1',
                      isVisible
                        ? 'text-foreground hover:bg-muted'
                        : 'text-muted-foreground line-through opacity-55 hover:opacity-80',
                    )}
                  >
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: metric.color }}
                      aria-hidden="true"
                    />
                    <span>{metric.label}</span>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
