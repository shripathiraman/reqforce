import type { TokenUsageData } from '@/types/dashboard.types';

export type TokenMetricKey =
  | 'inputTokens'
  | 'inputUncachedTokens'
  | 'inputCachedTokens'
  | 'cacheWriteInputTokens'
  | 'inputAudioTokens'
  | 'outputTokens'
  | 'outputAudioTokens';

export interface TokenMetricDefinition {
  key: TokenMetricKey;
  label: string;
  color: string;
}

export const TOKEN_METRICS: readonly TokenMetricDefinition[] = [
  { key: 'inputTokens', label: 'Input tokens', color: '#2F5BD3' },
  { key: 'inputUncachedTokens', label: 'Input uncached tokens', color: '#6C8CEB' },
  { key: 'inputCachedTokens', label: 'Input cached tokens', color: '#1E9E89' },
  { key: 'cacheWriteInputTokens', label: 'Cache write input tokens', color: '#E5A000' },
  { key: 'inputAudioTokens', label: 'Input audio tokens', color: '#8B5CF6' },
  { key: 'outputTokens', label: 'Output tokens', color: '#2F8FF7' },
  { key: 'outputAudioTokens', label: 'Output audio tokens', color: '#D6336C' },
] as const;

export const DEFAULT_VISIBLE_METRICS: TokenMetricKey[] = TOKEN_METRICS.map((m) => m.key);

export type GroupByOption = 'none' | 'model' | 'day';
export type ChartTypeOption = 'line' | 'bar';

export interface NormalizedTokenUsagePoint {
  date: string;
  label: string;
  model?: string;
  project?: string;
  costEur: number;
  inputTokens: number;
  inputUncachedTokens: number;
  inputCachedTokens: number;
  cacheWriteInputTokens: number;
  inputAudioTokens: number;
  outputTokens: number;
  outputAudioTokens: number;
}

export interface TokenUsageFilters {
  model?: string;
  project?: string;
  startDate?: string;
  endDate?: string;
}

export interface AvailableDimensions {
  models: string[];
  projects: string[];
  hasModel: boolean;
  hasProject: boolean;
}

const toSafeCount = (value: unknown): number => {
  const num = Number(value);
  return Number.isFinite(num) && num >= 0 ? num : 0;
};

/**
 * Normalizes a raw API token usage entry, defaulting unavailable optional metrics to 0.
 */
export function normalizeTokenUsagePoint(entry: Partial<TokenUsageData>): NormalizedTokenUsagePoint {
  const inputTokens = toSafeCount(entry.inputTokens);
  const inputCachedTokens = toSafeCount(entry.inputCachedTokens);
  const inputUncachedTokens =
    entry.inputUncachedTokens !== undefined
      ? toSafeCount(entry.inputUncachedTokens)
      : entry.inputCachedTokens !== undefined
        ? Math.max(0, inputTokens - inputCachedTokens)
        : 0;

  return {
    date: String(entry.date ?? ''),
    label: String(entry.date ?? ''),
    model: entry.model?.trim() || undefined,
    project: entry.project?.trim() || undefined,
    costEur: toSafeCount(entry.costEur ?? entry.costEuro ?? entry.cost),
    inputTokens,
    inputUncachedTokens,
    inputCachedTokens,
    cacheWriteInputTokens: toSafeCount(entry.cacheWriteInputTokens),
    inputAudioTokens: toSafeCount(entry.inputAudioTokens),
    outputTokens: toSafeCount(entry.outputTokens),
    outputAudioTokens: toSafeCount(entry.outputAudioTokens),
  };
}

/**
 * Calculates total tokens without double-counting cached or uncached input tokens.
 * `inputTokens` already represents total text input tokens.
 */
export function calculateTotalTokens(points: readonly NormalizedTokenUsagePoint[]): number {
  return points.reduce(
    (sum, p) =>
      sum +
      p.inputTokens +
      p.cacheWriteInputTokens +
      p.inputAudioTokens +
      p.outputTokens +
      p.outputAudioTokens,
    0,
  );
}

/**
 * Extracts unique sorted values for optional filter dimensions present in the dataset.
 */
export function getAvailableDimensions(
  points: readonly NormalizedTokenUsagePoint[],
): AvailableDimensions {
  const modelSet = new Set<string>();
  const projectSet = new Set<string>();

  for (const p of points) {
    if (p.model) modelSet.add(p.model);
    if (p.project) projectSet.add(p.project);
  }

  const models = Array.from(modelSet).sort((a, b) => a.localeCompare(b));
  const projects = Array.from(projectSet).sort((a, b) => a.localeCompare(b));

  return {
    models,
    projects,
    hasModel: models.length > 0,
    hasProject: projects.length > 0,
  };
}

const toUtcDayKey = (value: string): string => {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toISOString().slice(0, 10);
};

export function filterTokenUsageData(
  points: readonly NormalizedTokenUsagePoint[],
  filters: TokenUsageFilters,
): NormalizedTokenUsagePoint[] {
  return points.filter((p) => {
    if (filters.model && filters.model !== 'all' && p.model !== filters.model) {
      return false;
    }
    if (filters.project && filters.project !== 'all' && p.project !== filters.project) {
      return false;
    }
    if (filters.startDate) {
      const dayKey = toUtcDayKey(p.date);
      if (dayKey < filters.startDate) return false;
    }
    if (filters.endDate) {
      const dayKey = toUtcDayKey(p.date);
      if (dayKey > filters.endDate) return false;
    }
    return true;
  });
}

function addPointMetrics(target: NormalizedTokenUsagePoint, source: NormalizedTokenUsagePoint): void {
  target.inputTokens += source.inputTokens;
  target.inputUncachedTokens += source.inputUncachedTokens;
  target.inputCachedTokens += source.inputCachedTokens;
  target.cacheWriteInputTokens += source.cacheWriteInputTokens;
  target.inputAudioTokens += source.inputAudioTokens;
  target.outputTokens += source.outputTokens;
  target.outputAudioTokens += source.outputAudioTokens;
  target.costEur += source.costEur;
}

export function groupTokenUsageData(
  points: readonly NormalizedTokenUsagePoint[],
  groupBy: GroupByOption,
): NormalizedTokenUsagePoint[] {
  if (groupBy === 'none') {
    return points.map((p) => ({ ...p, label: p.date }));
  }

  const buckets = new Map<string, NormalizedTokenUsagePoint>();

  for (const p of points) {
    const key = groupBy === 'model' ? p.model ?? 'Unknown model' : toUtcDayKey(p.date);
    const existing = buckets.get(key);
    if (existing) {
      addPointMetrics(existing, p);
    } else {
      buckets.set(key, {
        ...p,
        date: groupBy === 'day' ? key : p.date,
        label: key,
      });
    }
  }

  const grouped = Array.from(buckets.values());
  if (groupBy === 'day') {
    grouped.sort((a, b) => a.label.localeCompare(b.label));
  } else {
    grouped.sort((a, b) => calculateTotalTokens([b]) - calculateTotalTokens([a]));
  }
  return grouped;
}

export function formatAbbreviatedCount(value: number): string {
  const num = Number(value);
  if (!Number.isFinite(num) || num === 0) return '0';
  const abs = Math.abs(num);
  const sign = num < 0 ? '-' : '';

  const formatCompact = (divisor: number, suffix: string): string => {
    const scaled = abs / divisor;
    const rounded = scaled >= 100 ? Math.round(scaled) : Number(scaled.toFixed(1));
    return `${sign}${String(rounded).replace(/\.0$/, '')}${suffix}`;
  };

  if (abs >= 1_000_000_000) return formatCompact(1_000_000_000, 'B');
  if (abs >= 1_000_000) return formatCompact(1_000_000, 'M');
  if (abs >= 1_000) return formatCompact(1_000, 'K');
  return String(Math.round(num));
}

const UTC_MONTH_DAY = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});

const UTC_MONTH_DAY_YEAR = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
});

const hasExplicitTime = (value: string): boolean => {
  if (!value.includes('T')) return false;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return false;
  return parsed.getUTCHours() !== 0 || parsed.getUTCMinutes() !== 0;
};

export function formatUtcAxisTick(value: string): string {
  const parsed = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00Z` : value);
  if (Number.isNaN(parsed.getTime())) return value;
  const dayLabel = UTC_MONTH_DAY.format(parsed);
  if (hasExplicitTime(value)) {
    const hh = String(parsed.getUTCHours()).padStart(2, '0');
    const mm = String(parsed.getUTCMinutes()).padStart(2, '0');
    return `${dayLabel} ${hh}:${mm}`;
  }
  return dayLabel;
}

export function formatUtcTooltipLabel(value: string): string {
  const parsed = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00Z` : value);
  if (Number.isNaN(parsed.getTime())) return value;
  const dateLabel = UTC_MONTH_DAY_YEAR.format(parsed);
  if (hasExplicitTime(value)) {
    const hh = String(parsed.getUTCHours()).padStart(2, '0');
    const mm = String(parsed.getUTCMinutes()).padStart(2, '0');
    return `${dateLabel} ${hh}:${mm} UTC`;
  }
  return `${dateLabel} UTC`;
}
