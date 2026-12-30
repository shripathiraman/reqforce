import { useState } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { Loader2, RefreshCw } from 'lucide-react';
import { PolarAngleAxis, PolarGrid, Radar, RadarChart, ResponsiveContainer } from 'recharts';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useLatestEvaluationResult, useTriggerEvaluation } from '@/hooks/useEvaluation';
import { cn } from '@/utils/cn';
import { getErrorMessage } from '@/utils/http';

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

function getScoreColor(score: number) {
  if (score >= 0.8) return 'border-emerald-500 text-emerald-700 dark:text-emerald-400';
  if (score >= 0.6) return 'border-amber-500 text-amber-700 dark:text-amber-400';
  return 'border-rose-500 text-rose-700 dark:text-rose-400';
}

function getBarColor(score: number) {
  if (score >= 0.8) return 'bg-emerald-500';
  if (score >= 0.6) return 'bg-amber-500';
  return 'bg-rose-500';
}

function formatMetricName(name: string) {
  return name.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

const SHORT_NAMES: Record<string, string> = {
  correctness: 'Correct',
  completeness: 'Complete',
  faithfulness: 'Faithful',
  relevancy: 'Relevant',
  structural_quality: 'Structure',
};

export function EvalScoreCard({ testCaseId, readonly = false }: EvalScoreCardProps) {
  const [metricSet, setMetricSet] = useState<'lite' | 'full'>('lite');
  const { data: latestResult } = useLatestEvaluationResult(testCaseId);
  const triggerMutation = useTriggerEvaluation();

  const metrics = Object.entries(latestResult?.metrics ?? {});
  const passedCount = metrics.filter(([, metric]) => metric.passed).length;

  const handleEvaluate = () => {
    triggerMutation.mutate(
      { testCaseIds: [testCaseId], metricSet },
      {
        onSuccess: () => toast.success('Evaluation finished'),
        onError: (error) => toast.error(getErrorMessage(error, 'The evaluation failed')),
      },
    );
  };

  return (
    <div className="overflow-hidden rounded-xl border bg-card text-card-foreground shadow-sm">
      <div className="flex flex-wrap items-center gap-3 px-4 pt-4 pb-3">
        <div
          className={cn(
            'flex h-14 w-14 shrink-0 items-center justify-center rounded-full border-[3px] text-xl font-black',
            latestResult ? getScoreColor(latestResult.overallScore) : 'text-muted-foreground',
          )}
        >
          {latestResult ? Math.round(latestResult.overallScore * 100) : '—'}
        </div>

        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold leading-tight">
            {latestResult ? getQualityLabel(latestResult.overallScore) : 'No Results Yet'}
          </p>
          {metrics.length > 0 && (
            <p className="mt-0.5 text-xs text-muted-foreground">
              {passedCount} of {metrics.length} metrics passed
            </p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {!readonly && (
            <div
              role="group"
              aria-label="Metrics"
              className="flex items-center overflow-hidden rounded-md border bg-muted text-xs font-bold"
            >
              {(['lite', 'full'] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={metricSet === option}
                  onClick={() => setMetricSet(option)}
                  className={cn(
                    'px-3 py-1.5 transition-colors',
                    metricSet === option
                      ? 'bg-background text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {option === 'lite' ? 'Lite' : 'Full'}
                </button>
              ))}
            </div>
          )}
          <Button
            size="sm"
            onClick={handleEvaluate}
            disabled={triggerMutation.isPending}
            className="h-8 px-3 text-xs font-bold"
          >
            {triggerMutation.isPending ? (
              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
            )}
            Evaluate
          </Button>
        </div>
      </div>

      <p className="px-4 pb-3 text-xs text-muted-foreground">
        Compares the words of the test case with the requirement. No AI model is asked, so use the
        score as a hint for your review.
      </p>

      {metrics.length > 2 && (
        // The list below says the same in words
        <div aria-hidden="true" className="mx-4 mb-4 rounded-xl border bg-muted/40 p-3">
          <ResponsiveContainer width="100%" height={200}>
            <RadarChart
              accessibilityLayer={false}
              data={metrics.map(([name, metric]) => ({
                subject: SHORT_NAMES[name] ?? formatMetricName(name),
                value: Math.round(metric.score * 100),
              }))}
              margin={{ top: 10, right: 28, bottom: 10, left: 28 }}
            >
              <PolarGrid stroke="hsl(var(--border))" />
              <PolarAngleAxis
                dataKey="subject"
                tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11, fontWeight: 600 }}
              />
              <Radar
                dataKey="value"
                stroke="hsl(var(--primary))"
                fill="hsl(var(--primary))"
                fillOpacity={0.2}
              />
            </RadarChart>
          </ResponsiveContainer>
        </div>
      )}

      {metrics.length > 0 && (
        <ul className="divide-y px-4 pb-2">
          {metrics.map(([name, metric]) => {
            const percent = Math.round(metric.score * 100);
            return (
              <li key={name} className="space-y-1.5 py-3">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span>
                    {formatMetricName(name)}
                    <span className="ml-2 font-medium text-muted-foreground">
                      {metric.passed ? 'Passed' : 'Not passed'}
                    </span>
                  </span>
                  <span className="tabular-nums">{percent}%</span>
                </div>
                <div className="h-1.5 rounded-full bg-muted">
                  <div
                    className={cn('h-full rounded-full', getBarColor(metric.score))}
                    style={{ width: `${percent}%` }}
                  />
                </div>
                <p className="text-xs leading-snug text-muted-foreground">{metric.reason}</p>
              </li>
            );
          })}
        </ul>
      )}

      {latestResult && (
        <p className="border-t px-4 py-2.5 text-right text-xs text-muted-foreground">
          Evaluated {formatDistanceToNow(new Date(latestResult.evaluatedAt), { addSuffix: true })}
        </p>
      )}
    </div>
  );
}
