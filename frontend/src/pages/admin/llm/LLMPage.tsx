import { useState, useEffect } from 'react';
import { ErrorBoundary } from '@/components/shared/ErrorBoundary';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Slider } from '@/components/ui/slider';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  Loader2, Eye, EyeOff, Save, RotateCcw, Plug,
  FileText, Cog, MessageCircle, Target,
  CheckCircle2, XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { useLlmConfig } from '@/hooks/useSettings';
import { useUpdateLlmConfig, useTestLlmConnection, useResetLlmConfig } from '@/hooks/useSettingsMutations';
import { getErrorMessage } from '@/utils/http';
import { cn } from '@/utils/cn';

// ─── Types ───────────────────────────────────────────────────

interface LlmConfigData {
  primary: { provider: string; apiKey: string; simpleModel: string; largeModel: string };
  fallback: { provider: string; apiKey: string; simpleModel: string; largeModel: string };
  parsing: TaskTuning;
  generation: TaskTuning;
  chatbot: TaskTuning;
  intent: TaskTuning;
}

interface TaskTuning {
  temperature: number;
  maxTokens: number;
  timeoutMs: number;
}

// ─── Provider / Model Data ───────────────────────────────────

interface ProviderInfo {
  value: string;
  label: string;
  accent: string;
  bgAccent: string;
}

const PROVIDERS: ProviderInfo[] = [
  { value: 'groq',      label: 'Groq',             accent: 'border-l-orange-500', bgAccent: 'bg-orange-50 dark:bg-orange-950/20' },
  { value: 'openai',    label: 'OpenAI',           accent: 'border-l-green-500',  bgAccent: 'bg-green-50 dark:bg-green-950/20' },
  { value: 'testleaf',  label: 'TestLeaf',         accent: 'border-l-teal-500',   bgAccent: 'bg-teal-50 dark:bg-teal-950/20' },
  { value: 'gemini',    label: 'Google Gemini',    accent: 'border-l-blue-500',   bgAccent: 'bg-blue-50 dark:bg-blue-950/20' },
  { value: 'anthropic', label: 'Anthropic Claude', accent: 'border-l-violet-500', bgAccent: 'bg-violet-50 dark:bg-violet-950/20' },
];

const MODEL_MAP: Record<string, { simple: string[]; large: string[] }> = {
  groq: {
    simple: ['llama-3.1-8b-instant', 'llama-3.2-3b-preview', 'gemma2-9b-it', 'mixtral-8x7b-32768'],
    large:  ['llama-3.3-70b-versatile', 'llama-3.1-70b-versatile', 'llama3-70b-8192', 'llama-3.2-90b-vision-preview'],
  },
  openai: {
    simple: ['gpt-4o-mini', 'gpt-3.5-turbo', 'gpt-4o-mini-2024-07-18'],
    large:  ['gpt-4o', 'gpt-4-turbo', 'gpt-4', 'gpt-4o-2024-08-06'],
  },
  testleaf: {
    simple: ['testleaf-fast', 'testleaf-lite'],
    large:  ['testleaf-pro', 'testleaf-ultra'],
  },
  gemini: {
    simple: ['gemini-1.5-flash', 'gemini-1.5-flash-8b', 'gemini-2.0-flash-lite'],
    large:  ['gemini-1.5-pro', 'gemini-2.0-flash', 'gemini-2.5-pro'],
  },
  anthropic: {
    simple: ['claude-haiku-3-5', 'claude-haiku-3'],
    large:  ['claude-sonnet-4', 'claude-sonnet-3-7', 'claude-opus-4'],
  },
};

function getSimpleModels(provider: string) {
  return MODEL_MAP[provider]?.simple ?? MODEL_MAP.groq.simple;
}
function getLargeModels(provider: string) {
  return MODEL_MAP[provider]?.large ?? MODEL_MAP.groq.large;
}
function getProviderInfo(value: string) {
  return PROVIDERS.find((p) => p.value === value) ?? PROVIDERS[0];
}

// ─── Defaults ────────────────────────────────────────────────

const DEFAULTS: LlmConfigData = {
  primary:    { provider: 'groq',   apiKey: '', simpleModel: 'llama-3.1-8b-instant', largeModel: 'llama-3.3-70b-versatile' },
  fallback:   { provider: 'openai', apiKey: '', simpleModel: 'gpt-4o-mini',          largeModel: 'gpt-4o' },
  parsing:    { temperature: 0.1, maxTokens: 1024,  timeoutMs: 15000 },
  generation: { temperature: 0.3, maxTokens: 4096,  timeoutMs: 60000 },
  chatbot:    { temperature: 0.5, maxTokens: 2048,  timeoutMs: 30000 },
  intent:     { temperature: 0.3, maxTokens: 256,   timeoutMs: 10000 },
};

// ─── Sub-components ──────────────────────────────────────────

function PasswordInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input
        type={show ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="pr-10"
      />
      <button
        type="button"
        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
        onClick={() => setShow(!show)}
      >
        {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}

function tempTrackColor(t: number) {
  if (t <= 0.3) return 'bg-green-500';
  if (t <= 0.7) return 'bg-yellow-500';
  return 'bg-red-500';
}

const TASK_ICONS: Record<string, React.ReactNode> = {
  Parsing:    <FileText className="h-4 w-4" />,
  Generation: <Cog className="h-4 w-4" />,
  Chatbot:    <MessageCircle className="h-4 w-4" />,
  Intent:     <Target className="h-4 w-4" />,
};

function TaskTuningCard({
  label,
  temperature,
  maxTokens,
  timeoutMs,
  onTemperatureChange,
  onMaxTokensChange,
  onTimeoutChange,
}: {
  label: string;
  temperature: number;
  maxTokens: number;
  timeoutMs: number;
  onTemperatureChange: (v: number) => void;
  onMaxTokensChange: (v: number) => void;
  onTimeoutChange: (v: number) => void;
}) {
  return (
    <Card className="shadow-sm">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-semibold flex items-center gap-2">
          {TASK_ICONS[label]} {label}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Temperature */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="text-xs font-medium text-muted-foreground">Temperature</label>
            <Badge variant="outline" className={cn('text-xs tabular-nums', tempTrackColor(temperature), 'text-white border-0')}>
              {temperature.toFixed(2)}
            </Badge>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] text-muted-foreground">0.0</span>
            <Slider
              value={[temperature]}
              onValueChange={([v]) => onTemperatureChange(v)}
              min={0}
              max={1}
              step={0.01}
              className="flex-1"
            />
            <span className="text-[10px] text-muted-foreground">1.0</span>
          </div>
        </div>
        {/* Max Tokens */}
        <div>
          <label className="text-xs font-medium text-muted-foreground">Max Tokens</label>
          <Input
            type="number"
            value={maxTokens}
            onChange={(e) => onMaxTokensChange(parseInt(e.target.value) || 0)}
            className="mt-1"
          />
          <p className="text-[10px] text-muted-foreground mt-1">Recommended: 1024–4096</p>
        </div>
        {/* Timeout */}
        <div>
          <label className="text-xs font-medium text-muted-foreground">Timeout</label>
          <Input
            type="number"
            value={timeoutMs}
            onChange={(e) => onTimeoutChange(parseInt(e.target.value) || 0)}
            className="mt-1"
          />
          <p className="text-[10px] text-muted-foreground mt-1">In milliseconds (e.g. 15000 = 15s)</p>
        </div>
      </CardContent>
    </Card>
  );
}

// ─── Provider Card ───────────────────────────────────────────

function ProviderCard({
  role,
  provider,
  setProvider,
  apiKey,
  setApiKey,
  simpleModel,
  setSimpleModel,
  largeModel,
  setLargeModel,
}: {
  role: 'Primary' | 'Fallback';
  provider: string;
  setProvider: (v: string) => void;
  apiKey: string;
  setApiKey: (v: string) => void;
  simpleModel: string;
  setSimpleModel: (v: string) => void;
  largeModel: string;
  setLargeModel: (v: string) => void;
}) {
  const info = getProviderInfo(provider);
  const testConnection = useTestLlmConnection();
  const [connectionStatus, setConnectionStatus] = useState<'idle' | 'success' | 'error'>('idle');

  const handleTest = () => {
    setConnectionStatus('idle');
    testConnection.mutate(
      { provider, apiKey },
      {
        onSuccess: (res) => {
          setConnectionStatus(res.success ? 'success' : 'error');
          if (res.success) toast.success(res.message);
          else toast.error(res.message);
        },
        onError: (err) => {
          setConnectionStatus('error');
          toast.error(getErrorMessage(err, 'Connection test failed'));
        },
      },
    );
  };

  return (
    <Card className={cn('border-l-4 shadow-sm', info.accent)}>
      <CardHeader className={cn('pb-3', info.bgAccent)}>
        <CardTitle className="text-sm font-semibold flex items-center gap-2">
          {info.label}
          <Badge variant="outline" className="text-[10px] font-normal ml-auto">{role}</Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 pt-4">
        {/* Provider dropdown */}
        <div>
          <label className="text-xs font-medium text-muted-foreground">Provider</label>
          <Select value={provider} onValueChange={setProvider}>
            <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
            <SelectContent>
              {PROVIDERS.map((p) => (
                <SelectItem key={p.value} value={p.value}>
                  <span className="flex items-center gap-2">
                    <span className={cn('h-2 w-2 rounded-full', p.accent.replace('border-l-', 'bg-'))} />
                    {p.label}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* API Key + Test Connection */}
        <div>
          <label className="text-xs font-medium text-muted-foreground">API Key</label>
          <div className="flex gap-2 mt-1">
            <div className="flex-1">
              <PasswordInput value={apiKey} onChange={(v) => { setApiKey(v); setConnectionStatus('idle'); }} placeholder={`Enter ${info.label} API key`} />
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={handleTest}
              disabled={!apiKey || testConnection.isPending}
              className="shrink-0"
            >
              {testConnection.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plug className="h-4 w-4" />}
              <span className="ml-1.5 hidden sm:inline">Test</span>
            </Button>
          </div>
          {connectionStatus === 'success' && (
            <div className="flex items-center gap-1 mt-1.5 text-xs text-green-600">
              <CheckCircle2 className="h-3.5 w-3.5" /> Connected
            </div>
          )}
          {connectionStatus === 'error' && (
            <div className="flex items-center gap-1 mt-1.5 text-xs text-red-600">
              <XCircle className="h-3.5 w-3.5" /> Invalid Key
            </div>
          )}
        </div>

        {/* Model Selection */}
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="text-xs font-medium text-muted-foreground">Simple Model</label>
            <Select value={simpleModel} onValueChange={setSimpleModel}>
              <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
              <SelectContent>
                {getSimpleModels(provider).map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">Large Model</label>
            <Select value={largeModel} onValueChange={setLargeModel}>
              <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
              <SelectContent>
                {getLargeModels(provider).map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// ─── Main Form ───────────────────────────────────────────────

function LlmConfigForm({ config }: { config?: LlmConfigData }) {
  const updateLlm = useUpdateLlmConfig();
  const resetLlm = useResetLlmConfig();
  const [showResetDialog, setShowResetDialog] = useState(false);

  const [primaryProvider, setPrimaryProvider]       = useState(config?.primary?.provider     || DEFAULTS.primary.provider);
  const [fallbackProvider, setFallbackProvider]     = useState(config?.fallback?.provider    || DEFAULTS.fallback.provider);
  const [primaryApiKey, setPrimaryApiKey]           = useState(config?.primary?.apiKey        || '');
  const [fallbackApiKey, setFallbackApiKey]         = useState(config?.fallback?.apiKey       || '');
  const [primarySimpleModel, setPrimarySimpleModel] = useState(config?.primary?.simpleModel  || DEFAULTS.primary.simpleModel);
  const [primaryLargeModel, setPrimaryLargeModel]   = useState(config?.primary?.largeModel   || DEFAULTS.primary.largeModel);
  const [fallbackSimpleModel, setFallbackSimpleModel] = useState(config?.fallback?.simpleModel || DEFAULTS.fallback.simpleModel);
  const [fallbackLargeModel, setFallbackLargeModel]   = useState(config?.fallback?.largeModel  || DEFAULTS.fallback.largeModel);

  const [parsing, setParsing]       = useState(config?.parsing     || DEFAULTS.parsing);
  const [generation, setGeneration] = useState(config?.generation  || DEFAULTS.generation);
  const [chatbot, setChatbot]       = useState(config?.chatbot     || DEFAULTS.chatbot);
  const [intent, setIntent]         = useState(config?.intent      || DEFAULTS.intent);

  // Reset models when provider changes
  useEffect(() => {
    const simple = getSimpleModels(primaryProvider);
    const large  = getLargeModels(primaryProvider);
    if (!simple.includes(primarySimpleModel)) setPrimarySimpleModel(simple[0]);
    if (!large.includes(primaryLargeModel))   setPrimaryLargeModel(large[0]);
  }, [primaryProvider]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const simple = getSimpleModels(fallbackProvider);
    const large  = getLargeModels(fallbackProvider);
    if (!simple.includes(fallbackSimpleModel)) setFallbackSimpleModel(simple[0]);
    if (!large.includes(fallbackLargeModel))   setFallbackLargeModel(large[0]);
  }, [fallbackProvider]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSave = () => {
    const payload: LlmConfigData = {
      primary:    { provider: primaryProvider,  apiKey: primaryApiKey,  simpleModel: primarySimpleModel,  largeModel: primaryLargeModel },
      fallback:   { provider: fallbackProvider, apiKey: fallbackApiKey, simpleModel: fallbackSimpleModel, largeModel: fallbackLargeModel },
      parsing,
      generation,
      chatbot,
      intent,
    };
    updateLlm.mutate(payload, {
      onSuccess: () => toast.success('LLM configuration saved'),
      onError: (error: unknown) => toast.error(getErrorMessage(error, 'Failed to save LLM configuration')),
    });
  };

  const handleReset = () => {
    resetLlm.mutate(undefined, {
      onSuccess: () => {
        toast.success('LLM configuration reset to defaults');
        setShowResetDialog(false);
      },
      onError: (error: unknown) => {
        toast.error(getErrorMessage(error, 'Failed to reset LLM configuration'));
        setShowResetDialog(false);
      },
    });
  };

  return (
    <>
      {/* ── Sticky Header Bar ── */}
      <div className="sticky top-0 z-20 -mx-6 border-b bg-background/95 backdrop-blur px-6 py-3 mb-6">
        <div className="mx-auto w-full max-w-7xl flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">LLM Configuration</h1>
            <p className="text-sm text-muted-foreground">Manage LLM provider settings and model selection.</p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={() => setShowResetDialog(true)} disabled={resetLlm.isPending}>
              <RotateCcw className="mr-2 h-4 w-4" />
              Reset to Defaults
            </Button>
            <Button onClick={handleSave} disabled={updateLlm.isPending}>
              {updateLlm.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
              Save Configuration
            </Button>
          </div>
        </div>
      </div>

      <div className="space-y-8">
        {/* ── Section 1: Provider Configuration ── */}
        <section>
          <h2 className="text-base font-semibold mb-1">Provider Configuration</h2>
          <p className="text-sm text-muted-foreground mb-4">Configure your primary and fallback LLM providers, API keys, and models.</p>
          <div className="grid gap-4 lg:grid-cols-2">
            <ProviderCard
              role="Primary"
              provider={primaryProvider}
              setProvider={setPrimaryProvider}
              apiKey={primaryApiKey}
              setApiKey={setPrimaryApiKey}
              simpleModel={primarySimpleModel}
              setSimpleModel={setPrimarySimpleModel}
              largeModel={primaryLargeModel}
              setLargeModel={setPrimaryLargeModel}
            />
            <ProviderCard
              role="Fallback"
              provider={fallbackProvider}
              setProvider={setFallbackProvider}
              apiKey={fallbackApiKey}
              setApiKey={setFallbackApiKey}
              simpleModel={fallbackSimpleModel}
              setSimpleModel={setFallbackSimpleModel}
              largeModel={fallbackLargeModel}
              setLargeModel={setFallbackLargeModel}
            />
          </div>
        </section>

        {/* ── Section 2: Task-Specific Tuning ── */}
        <section>
          <h2 className="text-base font-semibold mb-1">Task-Specific Tuning</h2>
          <p className="text-sm text-muted-foreground mb-4">Fine-tune temperature, tokens, and timeouts per task type.</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <TaskTuningCard
              label="Parsing"
              {...parsing}
              onTemperatureChange={(v) => setParsing((p) => ({ ...p, temperature: v }))}
              onMaxTokensChange={(v) => setParsing((p) => ({ ...p, maxTokens: v }))}
              onTimeoutChange={(v) => setParsing((p) => ({ ...p, timeoutMs: v }))}
            />
            <TaskTuningCard
              label="Generation"
              {...generation}
              onTemperatureChange={(v) => setGeneration((p) => ({ ...p, temperature: v }))}
              onMaxTokensChange={(v) => setGeneration((p) => ({ ...p, maxTokens: v }))}
              onTimeoutChange={(v) => setGeneration((p) => ({ ...p, timeoutMs: v }))}
            />
            <TaskTuningCard
              label="Chatbot"
              {...chatbot}
              onTemperatureChange={(v) => setChatbot((p) => ({ ...p, temperature: v }))}
              onMaxTokensChange={(v) => setChatbot((p) => ({ ...p, maxTokens: v }))}
              onTimeoutChange={(v) => setChatbot((p) => ({ ...p, timeoutMs: v }))}
            />
            <TaskTuningCard
              label="Intent"
              {...intent}
              onTemperatureChange={(v) => setIntent((p) => ({ ...p, temperature: v }))}
              onMaxTokensChange={(v) => setIntent((p) => ({ ...p, maxTokens: v }))}
              onTimeoutChange={(v) => setIntent((p) => ({ ...p, timeoutMs: v }))}
            />
          </div>
        </section>
      </div>

      {/* ── Reset Confirmation Dialog ── */}
      <Dialog open={showResetDialog} onOpenChange={setShowResetDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reset to Defaults?</DialogTitle>
            <DialogDescription>
              This will restore all LLM settings to their factory defaults. Any unsaved changes will be lost.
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
    </>
  );
}

// ─── Page Export ──────────────────────────────────────────────

export function LLMPage() {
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
    <div className="mx-auto w-full max-w-7xl animate-in fade-in duration-300">
      <ErrorBoundary>
        <LlmConfigForm key={key} config={config as LlmConfigData | undefined} />
      </ErrorBoundary>
    </div>
  );
}
