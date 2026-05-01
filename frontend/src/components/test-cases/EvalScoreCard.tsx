import { useEffect, useState } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { Loader2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useEvaluationRun, useLatestEvaluationResult, useTriggerEvaluation } from '@/hooks/useEvaluation';
import { useTheme } from '@/providers/ThemeProvider';
import { getErrorMessage } from '@/utils/http';
import { toast } from 'sonner';
import { cn } from '@/utils/cn';
import {
  RadarChart,
  Radar,
  PolarGrid,
  PolarAngleAxis,
  ResponsiveContainer,
} from 'recharts';

interface EvalScoreCardProps {
  testCaseId: string;
  readonly?: boolean;
}

function getQualityLabel(score: number) {
  if (score >= 0.8) return 'High Quality';
  if (score >= 0.6) return 'Medium Quality';
  if (score >= 0.4) return 'Low Quality';
  return 'Poor Quality';
}

function getScoreHex(score: number) {
  if (score >= 0.8) return '#10b981';
  if (score >= 0.6) return '#f59e0b';
  return '#ef4444';
}

// Scores > 1 mean the API returned them on a 0–100 scale instead of 0–1
function normalizeScore(raw: number): number {
  return raw > 1 ? raw / 100 : raw;
}

function getBarColor(score: number) {
  const s = normalizeScore(score);
  if (s >= 0.8) return 'bg-emerald-500';
  if (s >= 0.6) return 'bg-amber-500';
  return 'bg-rose-500';
}

function formatMetricName(name: string) {
  return name.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function shortMetricName(name: string): string {
  const map: Record<string, string> = {
    correctness: 'Correct',
    completeness: 'Complete',
    faithfulness: 'Faithful',
    relevancy: 'Relevant',
    structural_quality: 'Structure',
  };
  return map[name.toLowerCase()] ?? name.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function useIsDark(): boolean {
  const { theme } = useTheme();
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    const update = () => {
      if (theme === 'dark') { setIsDark(true); return; }
      if (theme === 'light') { setIsDark(false); return; }
      setIsDark(window.matchMedia('(prefers-color-scheme: dark)').matches);
    };
    update();
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, [theme]);

  return isDark;
}

export function EvalScoreCard({ testCaseId, readonly = false }: EvalScoreCardProps) {
  const isDark = useIsDark();
  const [activeRunId, setActiveRunId] = useState<string | null>(null);
  const [metricSet, setMetricSet] = useState<'lite' | 'full'>('lite');
  const latestResultQuery = useLatestEvaluationResult(testCaseId, !!testCaseId);
  const triggerMutation = useTriggerEvaluation();
  const runQuery = useEvaluationRun(activeRunId, !!activeRunId);

  useEffect(() => {
    if (runQuery.data?.status === 'completed' || runQuery.data?.status === 'failed') {
      latestResultQuery.refetch();
    }
  }, [runQuery.data?.status]);

  const latestResult = latestResultQuery.data;
  const isRunning = runQuery.data?.status === 'queued' || runQuery.data?.status === 'processing';
  const activeStatus = runQuery.data?.status;
  const metricsEntries = latestResult?.metrics ? Object.entries(latestResult.metrics) : [];

  const overallScore = latestResult ? Number(latestResult.overallScore) : null;
  const scorePercent = overallScore !== null ? Math.round(overallScore * 100) : null;
  const passedCount = metricsEntries.filter(([, m]) => (m as any).passed).length;

  const radarData = metricsEntries.map(([name, metric]) => ({
    subject: shortMetricName(name),
    value: Math.min(100, Math.round(normalizeScore(Number((metric as any).score)) * 100)),
    fullMark: 100,
  }));

  const chartColors = isDark
    ? { grid: '#1e293b', tick: '#94a3b8', stroke: '#22d3ee', fill: '#22d3ee' }
    : { grid: '#e2e8f0', tick: '#64748b', stroke: '#0ea5e9', fill: '#0ea5e9' };

  const handleEvaluate = () => {
    triggerMutation.mutate(
      { testCaseIds: [testCaseId], metricSet, priority: 'normal' },
      {
        onSuccess: (response) => {
          setActiveRunId(response.runId);
          toast.success('Evaluation queued');
        },
        onError: (error) => {
          toast.error(getErrorMessage(error, 'Failed to queue evaluation'));
        },
      },
    );
  };

  return (
    <div className={cn(
      'rounded-xl overflow-hidden border',
      isDark
        ? 'bg-slate-900 border-slate-700/60 text-slate-100'
        : 'bg-white border-slate-200 text-slate-900 shadow-sm',
    )}>

      {/* ── Header: score circle + labels + controls all on one row ── */}
      <div className="px-4 pt-4 pb-3 flex items-center gap-3">
        {/* Score circle */}
        <div
          className="w-14 h-14 rounded-full flex items-center justify-center text-xl font-black shrink-0"
          style={{
            border: `3px solid ${overallScore !== null ? getScoreHex(overallScore) : (isDark ? '#475569' : '#cbd5e1')}`,
            color: overallScore !== null ? getScoreHex(overallScore) : (isDark ? '#64748b' : '#94a3b8'),
          }}
        >
          {scorePercent !== null ? scorePercent : '—'}
        </div>

        {/* Quality label + dots */}
        <div className="flex-1 min-w-0">
          <p className={cn('font-bold text-sm leading-tight', isDark ? 'text-slate-100' : 'text-slate-800')}>
            {overallScore !== null ? getQualityLabel(overallScore) : 'No Results Yet'}
          </p>
          {metricsEntries.length > 0 && (
            <p className={cn('text-[11px] mt-0.5', isDark ? 'text-slate-400' : 'text-slate-500')}>
              {passedCount} of {metricsEntries.length} metrics passed
            </p>
          )}
          {metricsEntries.length > 0 && (
            <div className="flex gap-1 mt-1.5">
              {metricsEntries.map(([name, metric]) => (
                <span
                  key={name}
                  className={cn('w-2 h-2 rounded-full', (metric as any).passed ? 'bg-emerald-500' : 'bg-rose-500')}
                />
              ))}
            </div>
          )}
        </div>

        {/* Controls: LITE/FULL segmented (hidden when readonly) + EVALUATE — single row */}
        <div className="flex items-center gap-2 shrink-0">
          {!readonly && (
            <div className={cn(
              'flex items-center rounded-md border text-xs font-bold overflow-hidden',
              isDark ? 'border-slate-600 bg-slate-800' : 'border-slate-200 bg-slate-50',
            )}>
              {(['lite', 'full'] as const).map((opt) => (
                <button
                  key={opt}
                  onClick={(e) => { e.stopPropagation(); setMetricSet(opt); }}
                  className={cn(
                    'px-3 py-1.5 uppercase tracking-wider transition-colors',
                    metricSet === opt
                      ? isDark
                        ? 'bg-slate-600 text-slate-100'
                        : 'bg-white text-sky-600 shadow-sm'
                      : isDark
                        ? 'text-slate-400 hover:text-slate-200'
                        : 'text-slate-400 hover:text-slate-600',
                  )}
                >
                  {opt}
                </button>
              ))}
            </div>
          )}
          <Button
            size="sm"
            onClick={(e) => { e.stopPropagation(); handleEvaluate(); }}
            disabled={triggerMutation.isPending || isRunning}
            className="h-8 px-3 text-xs font-bold uppercase tracking-wider bg-sky-600 hover:bg-sky-500 text-white border-0 shadow-sm"
          >
            {(triggerMutation.isPending || isRunning)
              ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              : <RefreshCw className="mr-1.5 h-3.5 w-3.5" />}
            {isRunning ? 'Running' : 'Evaluate'}
          </Button>
        </div>
      </div>

      {/* Job status banner */}
      {activeStatus && (
        <div className={cn(
          'mx-4 mb-3 rounded-md px-3 py-1.5 text-xs font-medium flex items-center gap-1.5 border',
          isDark
            ? 'bg-sky-950/60 text-sky-400 border-sky-800/50'
            : 'bg-sky-50 text-sky-700 border-sky-200',
        )}>
          <Loader2 className="h-3 w-3 animate-spin" />
          <span>Job Status: <span className="font-bold uppercase">{activeStatus}</span></span>
        </div>
      )}

      {/* ── Radar chart ── */}
      {radarData.length > 0 && (
        <div className={cn(
          'mx-4 mb-4 rounded-xl border p-3',
          isDark ? 'bg-slate-950 border-slate-800/60' : 'bg-slate-50 border-slate-200',
        )}>
          <p className={cn(
            'text-[9px] font-bold uppercase tracking-[0.15em] text-center mb-2',
            isDark ? 'text-slate-500' : 'text-slate-400',
          )}>
            Score Shape
          </p>
          <ResponsiveContainer width="100%" height={200}>
            <RadarChart data={radarData} margin={{ top: 10, right: 28, bottom: 10, left: 28 }}>
              <PolarGrid stroke={chartColors.grid} />
              <PolarAngleAxis
                dataKey="subject"
                tick={{ fill: chartColors.tick, fontSize: 10, fontWeight: 600 }}
              />
              <Radar
                name="Score"
                dataKey="value"
                stroke={chartColors.stroke}
                fill={chartColors.fill}
                fillOpacity={0.2}
                dot={{ fill: chartColors.fill, r: 3, strokeWidth: 0 }}
              />
            </RadarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* ── Metric breakdown ── */}
      {metricsEntries.length > 0 ? (
        <div className="px-4 pb-2">
          <p className={cn(
            'text-[9px] font-bold uppercase tracking-[0.15em] mb-3',
            isDark ? 'text-slate-500' : 'text-slate-400',
          )}>
            Metric Breakdown
          </p>
          <div className={cn('divide-y', isDark ? 'divide-slate-800' : 'divide-slate-100')}>
            {metricsEntries.map(([name, metric]) => {
              const normalized = normalizeScore(Number((metric as any).score));
              const pct = Math.min(100, Math.round(normalized * 100));
              const passed = (metric as any).passed as boolean;
              const reason = (metric as any).reason as string | undefined;
              return (
                <div key={name} className="py-3 space-y-1.5">
                  {/* Label row */}
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className={cn(
                        'w-2.5 h-2.5 rounded-full shrink-0',
                        passed ? 'bg-emerald-500' : 'bg-rose-500',
                      )} />
                      <span className={cn(
                        'text-[10px] font-bold uppercase tracking-widest',
                        passed
                          ? isDark ? 'text-emerald-400' : 'text-emerald-700'
                          : isDark ? 'text-rose-400' : 'text-rose-700',
                      )}>
                        {formatMetricName(name)}
                      </span>
                    </div>
                    <span className={cn(
                      'text-xs font-bold tabular-nums',
                      pct >= 80
                        ? isDark ? 'text-emerald-400' : 'text-emerald-700'
                        : pct >= 60
                          ? isDark ? 'text-amber-400' : 'text-amber-700'
                          : isDark ? 'text-rose-400' : 'text-rose-700',
                    )}>
                      {pct}%
                    </span>
                  </div>
                  {/* Progress bar */}
                  <div className={cn('h-1.5 rounded-full', isDark ? 'bg-slate-800' : 'bg-slate-200')}>
                    <div
                      className={cn('h-full rounded-full transition-all duration-500', getBarColor(normalized))}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  {/* Reason */}
                  {reason && (
                    <p className={cn(
                      'text-[11px] leading-snug pl-5',
                      isDark ? 'text-slate-400' : 'text-slate-500',
                    )}>
                      {reason}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className={cn(
          'px-4 pb-4 text-center text-xs italic',
          isDark ? 'text-slate-600' : 'text-slate-400',
        )}>
          Run evaluation to see results
        </div>
      )}

      {/* ── Footer timestamp ── */}
      {latestResult?.evaluatedAt && (
        <div className={cn(
          'px-4 py-2.5 border-t',
          isDark ? 'border-slate-800' : 'border-slate-100',
        )}>
          <p className={cn(
            'text-[10px] font-medium uppercase tracking-widest text-right',
            isDark ? 'text-slate-600' : 'text-slate-400',
          )}>
            Generated {formatDistanceToNow(new Date(latestResult.evaluatedAt), { addSuffix: true })}
          </p>
        </div>
      )}
    </div>
  );
}
