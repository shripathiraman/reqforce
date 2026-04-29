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
    <Card className="border-sky-200/70 bg-gradient-to-br from-sky-50 via-white to-cyan-50 overflow-hidden shadow-sm hover:shadow-md transition-shadow duration-300">
      <CardHeader className="py-2 px-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-sky-100 text-sky-600">
              <Activity className="h-4 w-4" />
            </div>
            <div>
              <CardTitle className="text-sm font-bold text-slate-800">
                Evaluation Results
              </CardTitle>
              <CardDescription className="text-[10px] leading-tight">
                AI quality scoring
              </CardDescription>
            </div>
          </div>

          <div className="flex items-center gap-4">
            {latestResult && (
              <div className="flex flex-col items-end leading-none">
                <span className={cn("text-xl font-black tracking-tighter", scoreTone(Number(latestResult.overallScore)))}>
                  {Math.round(Number(latestResult.overallScore) * 100)}%
                </span>
                {latestResult.passed ? (
                  <span className="text-[9px] font-bold text-emerald-600 uppercase tracking-wider">Passed</span>
                ) : (
                  <span className="text-[9px] font-bold text-rose-600 uppercase tracking-wider">Failed</span>
                )}
              </div>
            )}
            
            <div className="flex flex-col gap-1.5">
              <div className="flex bg-neutral-100 dark:bg-neutral-800 p-0.5 rounded-md border text-[9px] font-bold">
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
                variant="default" 
                onClick={(e) => { e.stopPropagation(); handleEvaluate(); }} 
                disabled={triggerMutation.isPending || isRunning} 
                className="h-6 px-2 text-[9px] font-bold uppercase tracking-wider bg-sky-600 hover:bg-sky-700 text-white border-0 shadow-sm"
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
        </div>
      </CardHeader>
      
      <CardContent className="px-4 pb-2 space-y-2">
        {activeStatus && (
          <div className="rounded-md bg-sky-50 dark:bg-sky-900/20 px-2 py-0.5 text-[10px] font-medium text-sky-700 flex items-center gap-1.5 animate-pulse">
            <Loader2 className="h-2.5 w-2.5 animate-spin" />
            <span>Job Status: <span className="font-bold uppercase">{activeStatus}</span></span>
          </div>
        )}

        {/* 5-Column Metrics Grid */}
        <div className="grid grid-cols-5 gap-1">
          {metricsEntries.length > 0 ? metricsEntries.map(([name, metric]: [string, any]) => (
            <div 
              key={name} 
              className={cn(
                "flex flex-col items-center justify-center p-1 rounded-lg border bg-white/60 shadow-[0_1px_2px_rgba(0,0,0,0.05)] border-sky-100/50"
              )}
            >
              <p className="text-[8px] font-black uppercase text-slate-400 tracking-tighter truncate w-full text-center">
                {name.replace('_', ' ')}
              </p>
              <p className={cn("text-xs font-black", scoreTone(Number(metric.score)))}>
                {Math.round(Number(metric.score) * 100)}%
              </p>
            </div>
          )) : (
            <div className="rounded-md border border-dashed bg-white/40 p-2 text-center text-[10px] font-medium text-muted-foreground col-span-5 italic">
              Run evaluation to see results
            </div>
          )}
        </div>

        {/* Reasons List - Matching Screenshot */}
        {metricsEntries.length > 0 && (
          <div className="space-y-1 py-0.5">
            {metricsEntries.map(([name, metric]: [string, any]) => (
              <div key={name} className="flex gap-4 items-start text-[10px] leading-tight px-1">
                <span className="font-bold uppercase text-sky-600 shrink-0 w-[110px] text-[9px] tracking-tight">
                  {name.replace('_', ' ')}
                </span>
                <span className="text-slate-500 italic line-clamp-1 flex-1 leading-none">
                  {metric.reason || 'No details provided.'}
                </span>
              </div>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between pt-1 border-t border-sky-100/50">
          {latestResult?.evaluatedAt && (
            <p className="text-[8px] text-muted-foreground font-medium uppercase tracking-widest ml-auto">
              Generated {formatDistanceToNow(new Date(latestResult.evaluatedAt), { addSuffix: true })}
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
