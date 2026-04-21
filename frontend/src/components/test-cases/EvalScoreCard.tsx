import { useEffect, useState } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { Activity, Loader2, RefreshCw, ShieldCheck, ShieldX } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useEvaluationRun, useLatestEvaluationResult, useTriggerEvaluation } from '@/hooks/useEvaluation';
import { getErrorMessage } from '@/utils/http';
import { toast } from 'sonner';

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
  const latestResultQuery = useLatestEvaluationResult(testCaseId, !!testCaseId);
  const triggerMutation = useTriggerEvaluation();
  const runQuery = useEvaluationRun(activeRunId, !!activeRunId);

  useEffect(() => {
    if (runQuery.data?.status === 'completed' || runQuery.data?.status === 'failed') {
      latestResultQuery.refetch();
    }
  }, [latestResultQuery, runQuery.data?.status]);

  const latestResult = latestResultQuery.data;
  const isRunning = runQuery.data?.status === 'queued' || runQuery.data?.status === 'processing';
  const activeStatus = runQuery.data?.status;

  const handleEvaluate = () => {
    triggerMutation.mutate(
      { testCaseIds: [testCaseId], metricSet: 'lite', priority: 'normal' },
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
    <Card className="border-sky-200/70 bg-gradient-to-br from-sky-50 via-white to-cyan-50">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Activity className="h-4 w-4 text-sky-600" /> Evaluation
            </CardTitle>
            <CardDescription>
              DeepEval phase 1 score using correctness and faithfulness.
            </CardDescription>
          </div>
          <Button size="sm" variant="outline" onClick={handleEvaluate} disabled={triggerMutation.isPending || isRunning}>
            {(triggerMutation.isPending || isRunning) && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
            {!triggerMutation.isPending && !isRunning && <RefreshCw className="mr-1.5 h-4 w-4" />}
            {isRunning ? 'Running' : latestResult ? 'Re-evaluate' : 'Evaluate'}
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-end justify-between rounded-lg border border-sky-100 bg-white/70 px-4 py-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-sky-700">Overall Score</p>
            <p className={`mt-1 text-3xl font-semibold ${scoreTone(latestResult?.overallScore ?? null)}`}>
              {latestResult ? `${Math.round(latestResult.overallScore * 100)}%` : '—'}
            </p>
          </div>
          <div className="flex items-center gap-2 text-sm">
            {latestResult?.passed ? (
              <>
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                <span className="text-emerald-700">Passed</span>
              </>
            ) : latestResult ? (
              <>
                <ShieldX className="h-4 w-4 text-rose-600" />
                <span className="text-rose-700">Needs work</span>
              </>
            ) : (
              <span className="text-muted-foreground">Not evaluated</span>
            )}
          </div>
        </div>

        {activeStatus && (
          <div className="rounded-md border border-dashed border-sky-200 px-3 py-2 text-sm text-sky-700">
            Current run status: <span className="font-semibold capitalize">{activeStatus}</span>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          {latestResult ? Object.entries(latestResult.metrics).map(([name, metric]) => (
            <div key={name} className="rounded-lg border bg-white/80 p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-medium capitalize">{name.replace('_', ' ')}</p>
                <span className={`text-sm font-semibold ${scoreTone(metric.score)}`}>
                  {Math.round(metric.score * 100)}%
                </span>
              </div>
              <p className="mt-2 text-xs leading-5 text-muted-foreground">{metric.reason}</p>
            </div>
          )) : (
            <div className="rounded-lg border border-dashed bg-white/70 p-4 text-sm text-muted-foreground sm:col-span-2">
              No evaluation results yet. Run the first pass to generate correctness and faithfulness scores.
            </div>
          )}
        </div>

        {latestResult?.evaluatedAt && (
          <p className="text-xs text-muted-foreground">
            Last evaluated {formatDistanceToNow(new Date(latestResult.evaluatedAt), { addSuffix: true })}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
