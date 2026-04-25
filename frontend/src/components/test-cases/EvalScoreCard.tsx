import { useEffect, useState } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { Activity, Loader2, RefreshCw, ShieldCheck, ShieldX } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useEvaluationRun, useLatestEvaluationResult, useTriggerEvaluation } from '@/hooks/useEvaluation';
import { getErrorMessage } from '@/utils/http';
import { toast } from 'sonner';
import { cn } from '@/utils/cn';

interface EvalScoreCardProps {
  testCaseId: string;
}

function scoreTone(score: number | null) {
  if (score === null) return 'text-muted-foreground';
  if (score >= 0.8) return 'text-emerald-600';
  if (score >= 0.6) return 'text-amber-600';
  return 'text-rose-600';
}

export function EvalScoreCard({ testCaseId }: EvalScoreCardProps) {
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
    <Card className="border-sky-200/70 bg-gradient-to-br from-sky-50 via-white to-cyan-50 overflow-hidden">
      <CardHeader className="pb-3 px-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-sm font-bold">
              <Activity className="h-4 w-4 text-sky-600" /> Evaluation Results
            </CardTitle>
            <CardDescription className="text-[11px]">
              AI-powered quality scoring
            </CardDescription>
          </div>
          <div className="flex flex-col items-end gap-2">
            <div className="flex bg-neutral-100 dark:bg-neutral-800 p-0.5 rounded-md border text-[10px] font-bold">
              <button
                onClick={(e) => { e.stopPropagation(); setMetricSet('lite'); }}
                className={cn(
                  "px-2 py-0.5 rounded transition-all uppercase",
                  metricSet === 'lite' ? "bg-white dark:bg-neutral-700 shadow-sm text-sky-600" : "text-muted-foreground"
                )}
              >
                Lite
              </button>
              <button
                onClick={(e) => { e.stopPropagation(); setMetricSet('full'); }}
                className={cn(
                  "px-2 py-0.5 rounded transition-all uppercase",
                  metricSet === 'full' ? "bg-white dark:bg-neutral-700 shadow-sm text-sky-600" : "text-muted-foreground"
                )}
              >
                Full
              </button>
            </div>
            <Button 
              size="sm" 
              variant="outline" 
              onClick={(e) => { e.stopPropagation(); handleEvaluate(); }} 
              disabled={triggerMutation.isPending || isRunning} 
              className="h-7 px-2 text-[10px] font-bold uppercase tracking-wider"
            >
              {(triggerMutation.isPending || isRunning) ? (
                <Loader2 className="mr-1 h-3 w-3 animate-spin" />
              ) : (
                <RefreshCw className="mr-1 h-3 w-3" />
              )}
              {isRunning ? 'Running' : 'Evaluate'}
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4 px-4 pb-4">
        <div className="flex items-center justify-between rounded-md border border-sky-100 bg-white/70 px-3 py-2">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-sky-700">Score</p>
            <p className={cn("text-2xl font-bold", scoreTone(latestResult?.overallScore ?? null))}>
              {latestResult ? `${Math.round(Number(latestResult.overallScore) * 100)}%` : '—'}
            </p>
          </div>
          <div className="text-right">
            {latestResult?.passed ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700 uppercase">
                <ShieldCheck className="h-3 w-3" /> Passed
              </span>
            ) : latestResult ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700 uppercase">
                <ShieldX className="h-3 w-3" /> Failed
              </span>
            ) : (
              <span className="text-[10px] font-bold text-muted-foreground uppercase">Not Run</span>
            )}
          </div>
        </div>

        {activeStatus && (
          <div className="rounded-md bg-sky-50 dark:bg-sky-900/20 px-2 py-1 text-[10px] font-medium text-sky-700 flex items-center gap-1.5">
            <Loader2 className="h-2.5 w-2.5 animate-spin" />
            <span>Job Status: <span className="font-bold uppercase">{activeStatus}</span></span>
          </div>
        )}

        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {metricsEntries.length > 0 ? metricsEntries.map(([name, metric]: [string, any]) => (
            <div key={name} className={cn(
              "rounded-md border bg-white/80 p-2 shadow-sm",
              metricsEntries.length === 5 && name === 'correctness' ? 'sm:col-span-2 lg:col-span-1' : ''
            )}>
              <div className="flex items-center justify-between gap-2 border-b pb-1 mb-1.5">
                <p className="text-[10px] font-bold uppercase tracking-tight truncate">{name.replace('_', ' ')}</p>
                <span className={cn("text-[10px] font-black", scoreTone(Number(metric.score)))}>
                  {Math.round(Number(metric.score) * 100)}%
                </span>
              </div>
              <p className="text-[10px] leading-relaxed text-muted-foreground line-clamp-2 italic">
                "{metric.reason || 'No details provided.'}"
              </p>
            </div>
          )) : (
            <div className="rounded-md border border-dashed bg-white/70 p-4 text-center text-[10px] font-medium text-muted-foreground sm:col-span-2 lg:col-span-3 italic">
              Run evaluation to see metric breakdown
            </div>
          )}
        </div>

        {latestResult?.evaluatedAt && (
          <p className="text-[9px] text-muted-foreground text-right">
            Generated {formatDistanceToNow(new Date(latestResult.evaluatedAt), { addSuffix: true })}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
