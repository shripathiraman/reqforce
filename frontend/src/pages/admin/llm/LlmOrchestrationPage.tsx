import { useState, useEffect, useCallback, useId } from 'react';
import { ErrorBoundary } from '@/components/shared/ErrorBoundary';
import { PageContainer } from '@/components/shared/PageContainer';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  Loader2, Save, RotateCcw, Network, RotateCw, Shield, DollarSign,
  Eye, EyeOff, Zap, Settings2, LayoutTemplate
} from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/utils/cn';
import { useLlmConfig } from '@/hooks/useSettings';
import type { WorkflowTuning, LlmConfig } from '@/hooks/useSettings';
import { useUpdateLlmConfig, useResetLlmConfig, useTestLlmConnection } from '@/hooks/useSettingsMutations';
import { getErrorMessage } from '@/utils/http';
import { CredentialStatusBanner } from './CredentialStatusBanner';
import { WorkflowConfigTable } from './WorkflowConfigTable';
import { MODEL_MAP, PROVIDERS, WORKFLOW_DEFAULTS, WORKFLOW_KEYS, getModels, type WorkflowKey } from './workflows';
import { GuardrailSidebar } from './GuardrailSidebar';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

// ─── Types ───────────────────────────────────────────────────

interface GlobalRoutingState {
  primaryProvider: string;
  primarySimpleModel: string;
  primaryLargeModel: string;
  primaryApiKey: string;
  fallbackProvider: string;
  fallbackSimpleModel: string;
  fallbackLargeModel: string;
  fallbackApiKey: string;
}

interface ResilienceState {
  maxConcurrency: number;
  retryBackoffBaseMs: number;
  cacheEnabled: boolean;
  cacheTtlMs: number;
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
    primaryProvider: config?.primary?.provider || 'groq',
    primarySimpleModel: config?.primary?.simpleModel || 'openai/gpt-oss-20b',
    primaryLargeModel: config?.primary?.largeModel || 'openai/gpt-oss-120b',
    primaryApiKey: config?.primary?.apiKey || '',
    fallbackProvider: config?.fallback?.provider || 'openai',
    fallbackSimpleModel: config?.fallback?.simpleModel || 'gpt-6-luna',
    fallbackLargeModel: config?.fallback?.largeModel || 'gpt-6.2-sol',
    fallbackApiKey: config?.fallback?.apiKey || '',
  };
}

function extractResilience(config: LlmConfig | undefined): ResilienceState {
  return {
    maxConcurrency: config?.maxConcurrency ?? 5,
    retryBackoffBaseMs: config?.retryBackoffBaseMs ?? 1000,
    cacheEnabled: config?.cacheEnabled ?? false,
    cacheTtlMs: config?.cacheTtlMs ?? 86400000,
  };
}

function isMaskedKey(value: string): boolean {
  return /^\*+/.test(value);
}

// ─── ApiKeyInput ─────────────────────────────────────────────

function ApiKeyInput({
  label,
  provider,
  value,
  onChange,
}: {
  label: string;
  provider: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const id = useId();
  const [show, setShow] = useState(false);
  const testConnection = useTestLlmConnection();

  const handleTest = () => {
    testConnection.mutate(
      { provider, apiKey: value },
      {
        onSuccess: (r) => r.success ? toast.success(r.message) : toast.error(r.message),
        onError: (err) => toast.error(getErrorMessage(err, 'Connection test failed')),
      },
    );
  };

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        {label}
      </label>
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Input
            id={id}
            type={show ? 'text' : 'password'}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder="Paste your API key…"
            className="h-8 text-xs pr-8"
          />
          <button
            type="button"
            aria-label={`${show ? 'Hide' : 'Show'} ${label}`}
            onClick={() => setShow((v) => !v)}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
          >
            {show ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          </button>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="h-8 text-xs shrink-0"
          disabled={testConnection.isPending || !value || isMaskedKey(value)}
          onClick={handleTest}
        >
          {testConnection.isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : 'Test'}
        </Button>
      </div>
    </div>
  );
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
        All workflows inherit this routing unless individually overridden. Configure provider API keys below.
      </p>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Primary */}
        <div className="space-y-3">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Primary Provider</p>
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
                <SelectTrigger aria-label="Primary provider" className="h-8 text-xs w-36">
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
                  <SelectTrigger aria-label="Primary standard model" className="h-8 text-xs">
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
                  <SelectTrigger aria-label="Primary advanced model" className="h-8 text-xs">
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
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Fallback Provider</p>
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
                <SelectTrigger aria-label="Fallback provider" className="h-8 text-xs w-36">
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
                  <SelectTrigger aria-label="Fallback standard model" className="h-8 text-xs">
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
                  <SelectTrigger aria-label="Fallback advanced model" className="h-8 text-xs">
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

      {/* Provider Credentials */}
      <div className="mt-5 pt-4 border-t border-border/50">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-3">
          Provider API Keys
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <ApiKeyInput
            label={`${PROVIDERS.find((p) => p.value === routing.primaryProvider)?.label ?? 'Primary'} API Key`}
            provider={routing.primaryProvider}
            value={routing.primaryApiKey}
            onChange={(v) => onChange({ ...routing, primaryApiKey: v })}
          />
          <ApiKeyInput
            label={`${PROVIDERS.find((p) => p.value === routing.fallbackProvider)?.label ?? 'Fallback'} API Key`}
            provider={routing.fallbackProvider}
            value={routing.fallbackApiKey}
            onChange={(v) => onChange({ ...routing, fallbackApiKey: v })}
          />
        </div>
      </div>
    </Card>
  );
}

// ─── ResilienceCard ──────────────────────────────────────────

function ResilienceCard({
  resilience,
  onChange,
}: {
  resilience: ResilienceState;
  onChange: (r: ResilienceState) => void;
}) {
  const id = useId();
  return (
    <Card className="p-5">
      <div className="flex items-center gap-2 mb-1">
        <Zap className="h-4 w-4 text-muted-foreground" />
        <h2 className="text-sm font-semibold">Global Resilience</h2>
      </div>
      <p className="text-xs text-muted-foreground mb-4">
        Concurrency, retry backoff, and response caching behaviour applied workspace-wide.
      </p>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div>
          <label htmlFor={`${id}-concurrency`} className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground block mb-1.5">
            Max Concurrency
          </label>
          <Input
            id={`${id}-concurrency`}
            type="number"
            min={1}
            max={50}
            value={resilience.maxConcurrency}
            onChange={(e) => onChange({ ...resilience, maxConcurrency: Math.max(1, parseInt(e.target.value) || 1) })}
            className="h-8 text-xs"
          />
        </div>
        <div>
          <label htmlFor={`${id}-backoff`} className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground block mb-1.5">
            Retry Backoff (ms)
          </label>
          <Input
            id={`${id}-backoff`}
            type="number"
            min={100}
            value={resilience.retryBackoffBaseMs}
            onChange={(e) => onChange({ ...resilience, retryBackoffBaseMs: Math.max(100, parseInt(e.target.value) || 100) })}
            className="h-8 text-xs"
          />
        </div>
        <div>
          <label htmlFor={`${id}-ttl`} className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground block mb-1.5">
            Cache TTL (ms)
          </label>
          <Input
            id={`${id}-ttl`}
            type="number"
            min={0}
            value={resilience.cacheTtlMs}
            onChange={(e) => onChange({ ...resilience, cacheTtlMs: Math.max(0, parseInt(e.target.value) || 0) })}
            className="h-8 text-xs"
          />
        </div>
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground block mb-1.5">
            Response Cache
          </p>
          <button
            type="button"
            role="switch"
            aria-checked={resilience.cacheEnabled}
            aria-label="Response Cache"
            onClick={() => onChange({ ...resilience, cacheEnabled: !resilience.cacheEnabled })}
            className={cn(
              'relative inline-flex h-6 w-11 items-center rounded-full transition-colors mt-1',
              resilience.cacheEnabled ? 'bg-emerald-500' : 'bg-muted border border-border',
            )}
          >
            <span
              className={cn(
                'inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform',
                resilience.cacheEnabled ? 'translate-x-6' : 'translate-x-1',
              )}
            />
          </button>
          <span className="ml-2 text-xs text-muted-foreground align-middle">
            {resilience.cacheEnabled ? 'On' : 'Off'}
          </span>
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
  const [resilience, setResilience] = useState<ResilienceState>(() => extractResilience(config));

  const [savedWorkflow, setSavedWorkflow] = useState(() => JSON.stringify(extractWorkflows(config)));
  const [savedRouting, setSavedRouting] = useState(() => JSON.stringify(extractGlobalRouting(config)));
  const [savedResilience, setSavedResilience] = useState(() => JSON.stringify(extractResilience(config)));

  const isWorkflowDirty = JSON.stringify(workflows) !== savedWorkflow;
  const isGlobalDirty =
    JSON.stringify(globalRouting) !== savedRouting ||
    JSON.stringify(resilience) !== savedResilience;

  const isDirty = isWorkflowDirty || isGlobalDirty;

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
    const payload: LlmConfig = {
      ...workflows,
      primary: {
        provider: globalRouting.primaryProvider,
        simpleModel: globalRouting.primarySimpleModel,
        largeModel: globalRouting.primaryLargeModel,
        apiKey: globalRouting.primaryApiKey,
      },
      fallback: {
        provider: globalRouting.fallbackProvider,
        simpleModel: globalRouting.fallbackSimpleModel,
        largeModel: globalRouting.fallbackLargeModel,
        apiKey: globalRouting.fallbackApiKey,
      },
      maxConcurrency: resilience.maxConcurrency,
      retryBackoffBaseMs: resilience.retryBackoffBaseMs,
      cacheEnabled: resilience.cacheEnabled,
      cacheTtlMs: resilience.cacheTtlMs,
    };
    updateLlm.mutate(payload, {
      onSuccess: () => {
        toast.success('Routing policy saved');
        setSavedWorkflow(JSON.stringify(workflows));
        setSavedRouting(JSON.stringify(globalRouting));
        setSavedResilience(JSON.stringify(resilience));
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
        const defaultResilience = extractResilience(undefined);
        setWorkflows(defaultWorkflows);
        setGlobalRouting(defaultRouting);
        setResilience(defaultResilience);
        setSavedWorkflow(JSON.stringify(defaultWorkflows));
        setSavedRouting(JSON.stringify(defaultRouting));
        setSavedResilience(JSON.stringify(defaultResilience));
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
      description="Configure workspace routing, API credentials, and resilience settings."
      actions={actions}
    >
      <Tabs defaultValue="global" className="space-y-6">
        <TabsList className="bg-muted/50 p-1 h-10">
          <TabsTrigger value="global" className="px-6 relative">
            <Settings2 className="mr-2 h-4 w-4" />
            Global Setup
            {isGlobalDirty && (
              <span className="absolute top-1 right-1 flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500"></span>
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger value="workflows" className="px-6 relative">
            <LayoutTemplate className="mr-2 h-4 w-4" />
            Workflow Tuning
            {isWorkflowDirty && (
              <span className="absolute top-1 right-1 flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500"></span>
              </span>
            )}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="global" className="space-y-6 mt-0 animate-in fade-in slide-in-from-left-2 duration-300 focus-visible:outline-none">
          <CredentialStatusBanner />
          <DefaultRoutingCard routing={globalRouting} onChange={setGlobalRouting} />
          <ResilienceCard resilience={resilience} onChange={setResilience} />
        </TabsContent>

        <TabsContent value="workflows" className="space-y-6 mt-0 animate-in fade-in slide-in-from-right-2 duration-300 focus-visible:outline-none">
          <GuardrailStatsBar workflows={workflows} />
          <div className="grid gap-6 xl:grid-cols-[1fr_280px]">
            <section>
              <h2 className="text-base font-semibold mb-1">Workflow Routing Matrix</h2>
              <p className="text-sm text-muted-foreground mb-4">
                Workflows inherit the default routing policy. Use overrides to configure specific providers and models.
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
        </TabsContent>
      </Tabs>

      <Dialog open={showResetDialog} onOpenChange={setShowResetDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reset to Defaults?</DialogTitle>
            <DialogDescription>
              This will restore all orchestration settings — routing, API keys, and resilience — to factory defaults. Any unsaved changes will be lost.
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
