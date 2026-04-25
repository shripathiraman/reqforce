import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2, Plug, Settings2, CheckCircle2, XCircle, ArrowDownToLine, X } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/utils/cn';
import { useTestWorkflowConnectivity } from '@/hooks/useSettingsMutations';
import type { WorkflowTuning } from '@/hooks/useSettings';
import type { WorkflowKey } from './WorkflowConfigTable';
import { WORKFLOW_META, PROVIDERS, MODEL_MAP } from './WorkflowConfigTable';
import { ExecutionProfileBadge } from './ExecutionProfileBadge';
import { WorkflowAdvancedDrawer } from './WorkflowAdvancedDrawer';
import { getErrorMessage } from '@/utils/http';

interface WorkflowConfigRowProps {
  workflowKey: WorkflowKey;
  tuning: WorkflowTuning;
  globalPrimary: { provider: string; simpleModel: string; largeModel: string };
  globalFallback: { provider: string; simpleModel: string; largeModel: string };
  onTuningChange: (tuning: WorkflowTuning) => void;
}

function getModelsForProvider(provider: string): string[] {
  const map = MODEL_MAP[provider];
  if (!map) return [];
  return [...map.simple, ...map.large];
}

function providerLabel(value: string): string {
  return PROVIDERS.find((p) => p.value === value)?.label ?? value;
}

export function WorkflowConfigRow({
  workflowKey,
  tuning,
  globalPrimary,
  globalFallback,
  onTuningChange,
}: WorkflowConfigRowProps) {
  const meta = WORKFLOW_META[workflowKey];
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const testWorkflow = useTestWorkflowConnectivity();

  const isDeepEval = workflowKey === 'deepevalEvaluation';
  const hasOverride = !!(tuning.primaryProvider || tuning.fallbackProvider);

  const effectivePrimaryProvider = tuning.primaryProvider || globalPrimary.provider;
  const effectiveFallbackProvider = tuning.fallbackProvider || globalFallback.provider;

  const enableOverride = () => {
    onTuningChange({
      ...tuning,
      primaryProvider: globalPrimary.provider,
      primaryModel: globalPrimary.simpleModel,
      fallbackProvider: globalFallback.provider,
      fallbackModel: globalFallback.simpleModel,
    });
  };

  const clearOverride = () => {
    onTuningChange({
      ...tuning,
      primaryProvider: null,
      primaryModel: null,
      fallbackProvider: null,
      fallbackModel: null,
    });
  };

  const handleTest = () => {
    setConnectionStatus('idle');
    testWorkflow.mutate(
      { workflow: workflowKey },
      {
        onSuccess: (res) => {
          setConnectionStatus(res.success ? 'success' : 'error');
          if (res.success) toast.success(`${meta.label}: ${res.message}`);
          else toast.error(`${meta.label}: ${res.message}`);
        },
        onError: (err) => {
          setConnectionStatus('error');
          toast.error(getErrorMessage(err, 'Connectivity test failed'));
        },
      },
    );
  };

  return (
    <>
      <div className={cn(
        'grid grid-cols-[1fr] gap-4 rounded-xl border border-border/50 p-4 transition-all hover:border-border hover:shadow-sm',
        'lg:grid-cols-[minmax(220px,1.3fr)_120px_1fr_auto]',
        isDeepEval && 'opacity-75',
      )}>
        {/* Workflow Name + Description */}
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-semibold">{meta.icon} {meta.label}</span>
            <ExecutionProfileBadge workflowKey={workflowKey} />
          </div>
          <p className="text-[11px] text-muted-foreground mt-1 line-clamp-2">{meta.description}</p>
        </div>

        {/* Connection status indicator */}
        <div className="hidden lg:flex items-center justify-center">
          {connectionStatus === 'success' && <CheckCircle2 className="h-4 w-4 text-emerald-500" />}
          {connectionStatus === 'error' && <XCircle className="h-4 w-4 text-red-500" />}
          {connectionStatus === 'idle' && <span className="h-2 w-2 rounded-full bg-muted" />}
        </div>

        {/* Routing column — inherit or override */}
        <div className="space-y-2">
          {isDeepEval ? (
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground italic">Managed by eval-service</p>
              <p className="text-[11px] text-muted-foreground">Fallback: N/A</p>
            </div>
          ) : hasOverride ? (
            <div className="space-y-2">
              {/* Primary override row */}
              <div>
                <p className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider mb-1">
                  Primary override
                </p>
                <div className="flex gap-1.5">
                  <Select
                    value={tuning.primaryProvider || ''}
                    onValueChange={(v) =>
                      onTuningChange({ ...tuning, primaryProvider: v || null, primaryModel: null })
                    }
                  >
                    <SelectTrigger className="h-7 text-xs flex-1 min-w-0">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {PROVIDERS.map((p) => (
                        <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select
                    value={tuning.primaryModel || ''}
                    onValueChange={(v) => onTuningChange({ ...tuning, primaryModel: v || null })}
                  >
                    <SelectTrigger className="h-7 text-xs flex-1 min-w-0">
                      <SelectValue placeholder={globalPrimary.simpleModel} />
                    </SelectTrigger>
                    <SelectContent>
                      {getModelsForProvider(effectivePrimaryProvider).map((m) => (
                        <SelectItem key={m} value={m}>{m}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Fallback override row */}
              <div>
                <p className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider mb-1">
                  Fallback override
                </p>
                <div className="flex gap-1.5">
                  <Select
                    value={tuning.fallbackProvider || ''}
                    onValueChange={(v) =>
                      onTuningChange({ ...tuning, fallbackProvider: v || null, fallbackModel: null })
                    }
                  >
                    <SelectTrigger className="h-7 text-xs flex-1 min-w-0">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {PROVIDERS.map((p) => (
                        <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select
                    value={tuning.fallbackModel || ''}
                    onValueChange={(v) => onTuningChange({ ...tuning, fallbackModel: v || null })}
                  >
                    <SelectTrigger className="h-7 text-xs flex-1 min-w-0">
                      <SelectValue placeholder={globalFallback.simpleModel} />
                    </SelectTrigger>
                    <SelectContent>
                      {getModelsForProvider(effectiveFallbackProvider).map((m) => (
                        <SelectItem key={m} value={m}>{m}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <button
                onClick={clearOverride}
                className="flex items-center gap-1 text-[11px] text-muted-foreground hover:text-destructive transition-colors"
              >
                <X className="h-3 w-3" />
                Clear override
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 flex-wrap pt-1">
              <Badge variant="secondary" className="gap-1.5 text-[11px] font-normal">
                <ArrowDownToLine className="h-3 w-3" />
                {providerLabel(globalPrimary.provider)} → {providerLabel(globalFallback.provider)}
              </Badge>
              <Button
                variant="ghost"
                size="sm"
                className="h-6 text-[11px] px-2 text-muted-foreground hover:text-foreground"
                onClick={enableOverride}
              >
                Override
              </Button>
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="flex items-start gap-1.5 pt-4 lg:pt-0 lg:items-center">
          <Button
            variant="ghost"
            size="sm"
            className="h-8 gap-1 text-xs"
            onClick={handleTest}
            disabled={testWorkflow.isPending || isDeepEval}
          >
            {testWorkflow.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plug className="h-3.5 w-3.5" />}
            Test
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="h-8 gap-1 text-xs"
            onClick={() => setDrawerOpen(true)}
          >
            <Settings2 className="h-3.5 w-3.5" />
            Settings
          </Button>
        </div>
      </div>

      <WorkflowAdvancedDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        workflowKey={workflowKey}
        tuning={tuning}
        onTuningChange={onTuningChange}
      />
    </>
  );
}
