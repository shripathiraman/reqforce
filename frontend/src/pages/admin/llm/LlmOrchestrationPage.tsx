import { useState, useEffect, useRef, useCallback } from 'react';
import { ErrorBoundary } from '@/components/shared/ErrorBoundary';
import { PageContainer } from '@/components/shared/PageContainer';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Loader2, Save, RotateCcw, Network, RotateCw, Shield, DollarSign } from 'lucide-react';
import { toast } from 'sonner';
import { useLlmConfig } from '@/hooks/useSettings';
import type { WorkflowTuning, LlmConfig } from '@/hooks/useSettings';
import { useUpdateLlmConfig, useResetLlmConfig } from '@/hooks/useSettingsMutations';
import { getErrorMessage } from '@/utils/http';
import { CredentialStatusBanner } from './CredentialStatusBanner';
import { WorkflowConfigTable, WORKFLOW_KEYS, WORKFLOW_DEFAULTS, PROVIDERS, MODEL_MAP } from './WorkflowConfigTable';
import type { WorkflowKey } from './WorkflowConfigTable';
import { GuardrailSidebar } from './GuardrailSidebar';

// ─── Types ───────────────────────────────────────────────────

interface GlobalRoutingState {
  primaryProvider: string;
  primarySimpleModel: string;
  primaryLargeModel: string;
  fallbackProvider: string;
  fallbackSimpleModel: string;
  fallbackLargeModel: string;
}

// ─── Helpers ─────────────────────────────────────────────────

function extractWorkflows(config: LlmConfig | undefined): Record<WorkflowKey, WorkflowTuning> {
  if (!config) return { ...WORKFLOW_DEFAULTS };
  const result = {} as Record<WorkflowKey, WorkflowTuning>;
  for (const key of WORKFLOW_KEYS) {
    result[key] = config[key] || WORKFLOW_DEFAULTS[key];
  }
  return result;
}

function extractGlobalRouting(config: LlmConfig | undefined): GlobalRoutingState {
  return {
    primaryProvider: config?.primary?.provider || 'openai',
    primarySimpleModel: config?.primary?.simpleModel || 'gpt-5.4-mini',
    primaryLargeModel: config?.primary?.largeModel || 'gpt-5.4',
    fallbackProvider: config?.fallback?.provider || 'groq',
    fallbackSimpleModel: config?.fallback?.simpleModel || 'llama-3.1-8b-instant',
    fallbackLargeModel: config?.fallback?.largeModel || 'llama-3.3-70b-versatile',
  };
}

function getModels(provider: string): string[] {
  const map = MODEL_MAP[provider];
  if (!map) return [];
  return [...map.simple, ...map.large];
}

// ─── DefaultRoutingCard ──────────────────────────────────────

function DefaultRoutingCard({
  routing,
  onChange,
}: {
  routing: GlobalRoutingState;
  onChange: (r: GlobalRoutingState) => void;
}) {
  return (
    <Card className="p-5">
      <div className="flex items-center gap-2 mb-1">
        <Network className="h-4 w-4 text-muted-foreground" />
        <h2 className="text-sm font-semibold">Default Routing Policy</h2>
        <Badge variant="secondary" className="text-xs">Workspace-wide</Badge>
      </div>
      <p className="text-xs text-muted-foreground mb-5">
        All workflows inherit this routing unless individually overridden. API credentials are managed in{' '}
        <strong>API Credentials</strong>.
      </p>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Primary */}
        <div className="space-y-3">
          <label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Primary Provider
          </label>
          <div className="space-y-2">
            <div className="flex gap-2 items-center">
              <Select
                value={routing.primaryProvider}
                onValueChange={(v) =>
                  onChange({
                    ...routing,
                    primaryProvider: v,
                    primarySimpleModel: MODEL_MAP[v]?.simple[0] || '',
                    primaryLargeModel: MODEL_MAP[v]?.large[0] || '',
                  })
                }
              >
                <SelectTrigger className="h-8 text-xs w-36">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PROVIDERS.map((p) => (
                    <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <p className="text-[10px] text-muted-foreground mb-1">Standard model</p>
                <Select
                  value={routing.primarySimpleModel}
                  onValueChange={(v) => onChange({ ...routing, primarySimpleModel: v })}
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {getModels(routing.primaryProvider).map((m) => (
                      <SelectItem key={m} value={m}>{m}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <p className="text-[10px] text-muted-foreground mb-1">Advanced model</p>
                <Select
                  value={routing.primaryLargeModel}
                  onValueChange={(v) => onChange({ ...routing, primaryLargeModel: v })}
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {getModels(routing.primaryProvider).map((m) => (
                      <SelectItem key={m} value={m}>{m}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
        </div>

        {/* Fallback */}
        <div className="space-y-3">
          <label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Fallback Provider
          </label>
          <div className="space-y-2">
            <div className="flex gap-2 items-center">
              <Select
                value={routing.fallbackProvider}
                onValueChange={(v) =>
                  onChange({
                    ...routing,
                    fallbackProvider: v,
                    fallbackSimpleModel: MODEL_MAP[v]?.simple[0] || '',
                    fallbackLargeModel: MODEL_MAP[v]?.large[0] || '',
                  })
                }
              >
                <SelectTrigger className="h-8 text-xs w-36">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PROVIDERS.map((p) => (
                    <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <p className="text-[10px] text-muted-foreground mb-1">Standard model</p>
                <Select
                  value={routing.fallbackSimpleModel}
                  onValueChange={(v) => onChange({ ...routing, fallbackSimpleModel: v })}
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {getModels(routing.fallbackProvider).map((m) => (
                      <SelectItem key={m} value={m}>{m}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <p className="text-[10px] text-muted-foreground mb-1">Advanced model</p>
                <Select
                  value={routing.fallbackLargeModel}
                  onValueChange={(v) => onChange({ ...routing, fallbackLargeModel: v })}
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {getModels(routing.fallbackProvider).map((m) => (
                      <SelectItem key={m} value={m}>{m}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Card>
  );
}

// ─── GuardrailStatsBar ───────────────────────────────────────

function GuardrailStatsBar({ workflows }: { workflows: Record<WorkflowKey, WorkflowTuning> }) {
  const totalCeiling = Object.values(workflows).reduce((s, w) => s + (w.budgetCeilingUsd || 0), 0);
  const totalRetries = Object.values(workflows).reduce((s, w) => s + (w.retryCount || 0), 0);
  const schemaCount = Object.values(workflows).filter((w) => w.responseMode === 'schema' || w.responseMode === 'json').length;

  const costLevel = totalCeiling <= 0.2 ? 'Low' : totalCeiling <= 0.5 ? 'Moderate' : 'High';
  const costColor =
    costLevel === 'Low'
      ? 'text-emerald-600 dark:text-emerald-400'
      : costLevel === 'Moderate'
      ? 'text-amber-600 dark:text-amber-400'
      : 'text-red-600 dark:text-red-400';

  return (
    <div className="flex flex-wrap gap-4 rounded-xl border border-border/50 bg-muted/20 px-5 py-3">
      <div className="flex items-center gap-2">
        <DollarSign className="h-3.5 w-3.5 text-muted-foreground" />
        <span className="text-xs text-muted-foreground">Cost posture:</span>
        <span className={`text-xs font-semibold ${costColor}`}>{costLevel}</span>
        <span className="text-[11px] text-muted-foreground">(${totalCeiling.toFixed(2)} / call cycle)</span>
      </div>
      <div className="flex items-center gap-2">
        <RotateCw className="h-3.5 w-3.5 text-muted-foreground" />
        <span className="text-xs text-muted-foreground">{totalRetries} total retries</span>
      </div>
      <div className="flex items-center gap-2">
        <Shield className="h-3.5 w-3.5 text-muted-foreground" />
        <span className="text-xs text-muted-foreground">{schemaCount} workflows enforce schema/JSON mode</span>
      </div>
    </div>
  );
}

// ─── LlmOrchestrationForm ───────────────────────────────────

function LlmOrchestrationForm({ config }: { config?: LlmConfig }) {
  const updateLlm = useUpdateLlmConfig();
  const resetLlm = useResetLlmConfig();
  const [showResetDialog, setShowResetDialog] = useState(false);

  const [workflows, setWorkflows] = useState<Record<WorkflowKey, WorkflowTuning>>(() => extractWorkflows(config));
  const [globalRouting, setGlobalRouting] = useState<GlobalRoutingState>(() => extractGlobalRouting(config));

  const initialWorkflowSnapshot = useRef(JSON.stringify(extractWorkflows(config)));
  const initialRoutingSnapshot = useRef(JSON.stringify(extractGlobalRouting(config)));

  const isDirty =
    JSON.stringify(workflows) !== initialWorkflowSnapshot.current ||
    JSON.stringify(globalRouting) !== initialRoutingSnapshot.current;

  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty]);

  const handleWorkflowChange = useCallback((key: WorkflowKey, tuning: WorkflowTuning) => {
    setWorkflows((prev) => ({ ...prev, [key]: tuning }));
  }, []);

  const globalPrimary = {
    provider: globalRouting.primaryProvider,
    simpleModel: globalRouting.primarySimpleModel,
    largeModel: globalRouting.primaryLargeModel,
  };
  const globalFallback = {
    provider: globalRouting.fallbackProvider,
    simpleModel: globalRouting.fallbackSimpleModel,
    largeModel: globalRouting.fallbackLargeModel,
  };

  const handleSave = () => {
    // Include masked apiKey so the backend's key-preservation check keeps the real stored key
    const payload: any = {
      primary: {
        provider: globalRouting.primaryProvider,
        simpleModel: globalRouting.primarySimpleModel,
        largeModel: globalRouting.primaryLargeModel,
        apiKey: config?.primary?.apiKey,
      },
      fallback: {
        provider: globalRouting.fallbackProvider,
        simpleModel: globalRouting.fallbackSimpleModel,
        largeModel: globalRouting.fallbackLargeModel,
        apiKey: config?.fallback?.apiKey,
      },
    };
    for (const key of WORKFLOW_KEYS) {
      const { primaryProvider: _pp, fallbackProvider: _fp, ...tuning } = workflows[key] as any;
      payload[key] = tuning;
    }
    updateLlm.mutate(payload, {
      onSuccess: () => {
        toast.success('Routing policy saved');
        initialWorkflowSnapshot.current = JSON.stringify(workflows);
        initialRoutingSnapshot.current = JSON.stringify(globalRouting);
      },
      onError: (error: unknown) => toast.error(getErrorMessage(error, 'Failed to save routing policy')),
    });
  };

  const handleReset = () => {
    resetLlm.mutate(undefined, {
      onSuccess: () => {
        toast.success('Orchestration reset to defaults');
        const defaultWorkflows = { ...WORKFLOW_DEFAULTS };
        const defaultRouting = extractGlobalRouting(undefined);
        setWorkflows(defaultWorkflows);
        setGlobalRouting(defaultRouting);
        initialWorkflowSnapshot.current = JSON.stringify(defaultWorkflows);
        initialRoutingSnapshot.current = JSON.stringify(defaultRouting);
        setShowResetDialog(false);
      },
      onError: (error: unknown) => {
        toast.error(getErrorMessage(error, 'Failed to reset'));
        setShowResetDialog(false);
      },
    });
  };

  const actions = (
    <div className="flex items-center gap-2">
      {isDirty && (
        <span className="text-xs text-amber-600 dark:text-amber-400 font-medium mr-2">
          ● Unsaved changes
        </span>
      )}
      <Button variant="outline" size="sm" onClick={() => setShowResetDialog(true)} disabled={resetLlm.isPending}>
        <RotateCcw className="mr-2 h-4 w-4" />
        Reset Defaults
      </Button>
      <Button size="sm" onClick={handleSave} disabled={updateLlm.isPending || !isDirty}>
        {updateLlm.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
        Save Routing Policy
      </Button>
    </div>
  );

  return (
    <PageContainer
      title="LLM Orchestration"
      description="Configure workspace routing defaults and per-workflow overrides. API credentials are managed separately."
      actions={actions}
    >
      <div className="space-y-6">
        {/* ── Credential Status Banner ── */}
        <CredentialStatusBanner />

        {/* ── Default Routing Policy Card ── */}
        <DefaultRoutingCard routing={globalRouting} onChange={setGlobalRouting} />

        {/* ── Guardrail Stats Strip ── */}
        <GuardrailStatsBar workflows={workflows} />

        {/* ── Main Content: Table + Sidebar ── */}
        <div className="grid gap-6 xl:grid-cols-[1fr_280px]">
          <section>
            <h2 className="text-base font-semibold mb-1">Workflow Routing Matrix</h2>
            <p className="text-sm text-muted-foreground mb-4">
              Workflows inherit the default routing policy above. Use the override toggle to configure a workflow-specific provider and model.
            </p>
            <WorkflowConfigTable
              workflows={workflows}
              globalPrimary={globalPrimary}
              globalFallback={globalFallback}
              onWorkflowChange={handleWorkflowChange}
            />
          </section>

          <aside className="hidden xl:block">
            <GuardrailSidebar workflows={workflows} />
          </aside>
        </div>
      </div>

      <Dialog open={showResetDialog} onOpenChange={setShowResetDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reset to Defaults?</DialogTitle>
            <DialogDescription>
              This will restore all orchestration settings — including the default routing policy — to their factory defaults. Any unsaved changes will be lost.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowResetDialog(false)}>Cancel</Button>
            <Button variant="destructive" onClick={handleReset} disabled={resetLlm.isPending}>
              {resetLlm.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Reset to Defaults
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}

// ─── Page Export ──────────────────────────────────────────────

export function LlmOrchestrationPage() {
  const { data: config, isLoading } = useLlmConfig();
  const key = JSON.stringify(config);

  if (isLoading) {
    return (
      <div className="mx-auto w-full max-w-7xl animate-in fade-in duration-300">
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      </div>
    );
  }

  return (
    <ErrorBoundary>
      <LlmOrchestrationForm key={key} config={config as LlmConfig | undefined} />
    </ErrorBoundary>
  );
}

export { LlmOrchestrationPage as LLMPage };
