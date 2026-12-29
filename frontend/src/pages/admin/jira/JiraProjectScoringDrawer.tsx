import { Fragment, useState } from 'react';
import { toast } from 'sonner';
import {
  FlaskConical,
  Settings2,
  ListChecks,
  Loader2,
  CheckCircle2,
  BarChart2,
  ToggleLeft,
  ToggleRight,
  History,
  Crown,
  Filter,
} from 'lucide-react';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetFooter } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Slider } from '@/components/ui/slider';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/utils/cn';
import { formatRelative } from 'date-fns';
import {
  useFilteredTemplates,
  useScoringConfig,
  useScoringConfigHistory,
  useSaveScoringConfig,
  useRollbackScoringConfig,
  useTestScoringConfig,
} from '@/hooks/useScoringConfig';
import { useLlmConfig } from '@/hooks/useSettings';
import type {
  ScoringTemplate,
  ScoringRule,
  UpsertScoringConfigPayload,
  ConfigTestResult,
} from '@/types/scoring-config.types';
import type { JiraProject } from '@/types/jira.types';
import type { LlmConfig } from '@/hooks/useSettings';

const FIELD_LABELS: Record<string, string> = {
  title: 'Title',
  description: 'Description',
  businessValue: 'Business Value',
  acceptanceCriteria: 'Acceptance Criteria',
  constraints: 'Constraints',
};

const OPERATOR_LABELS: Record<string, string> = {
  equals: '=',
  contains: 'contains',
  greaterThan: '>',
  lessThan: '<',
  startsWith: 'starts with',
  endsWith: 'ends with',
  isEmpty: 'is empty',
  isNotEmpty: 'is not empty',
};

const OPERATORS_WITHOUT_VALUE = ['isEmpty', 'isNotEmpty'];

const LLM_MODEL_DEFAULT_SENTINEL = '__default__';

function buildLlmModelOptions(llmConfig: LlmConfig | undefined): { value: string; label: string }[] {
  const options: { value: string; label: string }[] = [
    { value: LLM_MODEL_DEFAULT_SENTINEL, label: 'Primary provider model (default)' },
  ];
  if (llmConfig) {
    const p = llmConfig.primary;
    if (p.simpleModel) options.push({ value: p.simpleModel, label: `${p.provider} – ${p.simpleModel} (simple)` });
    if (p.largeModel && p.largeModel !== p.simpleModel) options.push({ value: p.largeModel, label: `${p.provider} – ${p.largeModel} (large)` });
  }
  return options;
}

type Tab = 'rules' | 'advanced' | 'history';

function TabButton({
  tab,
  active,
  icon: Icon,
  label,
  onClick,
}: {
  tab: Tab;
  active: boolean;
  icon: React.ElementType;
  label: string;
  onClick: (t: Tab) => void;
}) {
  return (
    <button
      onClick={() => onClick(tab)}
      className={cn(
        'flex items-center gap-2 px-4 py-2 text-xs font-bold uppercase tracking-wider border-b-2 transition-colors',
        active
          ? 'border-blue-500 text-blue-600 dark:text-blue-400'
          : 'border-transparent text-muted-foreground hover:text-foreground',
      )}
    >
      <Icon className="w-3.5 h-3.5" />
      {label}
    </button>
  );
}

const INDUSTRY_LABELS: Record<string, string> = {
  financial_services: 'FinServ',
  healthcare: 'Healthcare',
  gaming: 'Gaming',
  ecommerce: 'E-commerce',
  generic: 'Generic',
};

function TemplateCard({
  template,
  selected,
  onSelect,
}: {
  template: ScoringTemplate;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      onClick={onSelect}
      className={cn(
        'w-full text-left rounded-xl border p-4 transition-all',
        selected
          ? 'border-blue-500 bg-blue-500/5 ring-1 ring-blue-500/30'
          : 'border-border bg-card hover:border-blue-400/50 hover:bg-muted/30',
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="font-semibold text-sm text-foreground">{template.name}</span>
            {template.tier === 'premium' && (
              <span className="inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded border border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400 uppercase tracking-wider">
                <Crown className="w-2.5 h-2.5" />
                Premium
              </span>
            )}
            {template.isBuiltin && (
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded border border-purple-500/30 bg-purple-500/10 text-purple-600 dark:text-purple-400 uppercase tracking-wider">
                Built-in
              </span>
            )}
          </div>
          {template.industry && template.industry !== 'generic' && (
            <span className="inline-block mt-1 text-[10px] font-medium px-1.5 py-0.5 rounded bg-muted text-muted-foreground uppercase tracking-wider">
              {INDUSTRY_LABELS[template.industry] ?? template.industry}
            </span>
          )}
          <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{template.description}</p>
          <p className="text-xs text-muted-foreground mt-1.5">{template.rules.length} rules</p>
        </div>
        {selected && <CheckCircle2 className="w-4 h-4 text-blue-500 flex-shrink-0 mt-0.5" />}
      </div>
    </button>
  );
}

function RuleRow({
  rule,
  onToggle,
}: {
  rule: ScoringRule;
  onToggle: () => void;
}) {
  // The Rule Engine page saves `conditions`. The built-in templates still have one `condition`.
  const conditions = rule.conditions ?? (rule.condition ? [rule.condition] : []);

  return (
    <div
      className={cn(
        'flex items-center gap-3 p-3 rounded-lg border transition-opacity',
        rule.enabled ? 'border-border bg-card' : 'border-border/50 bg-muted/20 opacity-60',
      )}
    >
      <button
        type="button"
        role="switch"
        aria-checked={rule.enabled}
        aria-label={rule.name}
        onClick={onToggle}
        className="flex-shrink-0 rounded p-0.5 text-muted-foreground hover:text-foreground transition-colors">
        {rule.enabled ? (
          <ToggleRight className="w-5 h-5 text-blue-500" />
        ) : (
          <ToggleLeft className="w-5 h-5" />
        )}
      </button>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-foreground">{rule.name}</p>
        <p className="text-xs text-muted-foreground mt-0.5">
          IF{' '}
          {conditions.map((condition, index) => (
            <Fragment key={index}>
              {index > 0 && ` ${rule.logicJoin ?? 'AND'} `}
              <span className="font-mono text-foreground/80">
                {FIELD_LABELS[condition.field] ?? condition.field}
              </span>{' '}
              <span className="font-mono text-blue-600 dark:text-blue-400">
                {OPERATOR_LABELS[condition.operator] ?? condition.operator}
              </span>
              {!OPERATORS_WITHOUT_VALUE.includes(condition.operator) && (
                <>
                  {' '}
                  <span className="font-mono text-foreground/80">"{condition.value}"</span>
                </>
              )}
            </Fragment>
          ))}
        </p>
      </div>
      <div className="flex-shrink-0">
        <span
          className={cn(
            'text-xs font-bold px-2 py-1 rounded-full',
            rule.points > 0
              ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
              : 'bg-red-500/10 text-red-600 dark:text-red-400',
          )}
        >
          {rule.points > 0 ? '+' : ''}{rule.points} pts
        </span>
      </div>
    </div>
  );
}

function TestPanel({
  projectId,
  rules,
}: {
  projectId: string;
  rules: ScoringRule[];
}) {
  const testMutation = useTestScoringConfig(projectId);
  const [results, setResults] = useState<ConfigTestResult[] | null>(null);

  const run = async () => {
    try {
      const data = await testMutation.mutateAsync({ proposedRules: rules, limit: 10 });
      setResults(data);
    } catch {
      toast.error('Test run failed');
    }
  };

  return (
    <div className="rounded-xl border border-border bg-card p-4 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-foreground">Dry-Run Test</h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Run against the last 10 scored tickets — no DB writes.
          </p>
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={run}
          disabled={testMutation.isPending || rules.length === 0}
          className="text-xs h-8"
        >
          {testMutation.isPending ? (
            <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
          ) : (
            <FlaskConical className="w-3.5 h-3.5 mr-1.5" />
          )}
          Run Test
        </Button>
      </div>

      {results && (
        <div className="space-y-2">
          {results.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4 border border-dashed border-border rounded-lg">
              No scored tickets found in this project.
            </p>
          ) : (
            results.map((r) => (
              <div
                key={r.ticketKey}
                className="flex items-center gap-3 p-3 rounded-lg border border-border bg-muted/20 text-sm"
              >
                <span className="font-mono text-xs font-semibold text-foreground w-20 flex-shrink-0">
                  {r.ticketKey}
                </span>
                <span className="flex-1 min-w-0 text-xs text-muted-foreground truncate">
                  {r.summary}
                </span>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <span className="text-xs text-muted-foreground">
                    {r.currentScore ?? '—'} → {r.proposedScore}
                  </span>
                  {r.delta != null && (
                    <Badge
                      variant="outline"
                      className={cn(
                        'text-[10px] font-bold',
                        r.delta > 0
                          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                          : r.delta < 0
                          ? 'border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400'
                          : 'border-border text-muted-foreground',
                      )}
                    >
                      {r.delta > 0 ? '+' : ''}{r.delta}
                    </Badge>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

interface JiraProjectScoringDrawerProps {
  project: JiraProject | null;
  open: boolean;
  onClose: () => void;
}

const INDUSTRY_ALL = '__all__';

const INDUSTRY_OPTIONS = [
  { value: INDUSTRY_ALL, label: 'All Industries' },
  { value: 'generic', label: 'Generic' },
  { value: 'financial_services', label: 'Financial Services' },
  { value: 'healthcare', label: 'Healthcare / HIPAA' },
  { value: 'gaming', label: 'Gaming' },
  { value: 'ecommerce', label: 'E-commerce' },
];

export function JiraProjectScoringDrawer({ project, open, onClose }: JiraProjectScoringDrawerProps) {
  const [activeTab, setActiveTab] = useState<Tab>('rules');
  const [changeSummary, setChangeSummary] = useState('');
  const [industryFilter, setIndustryFilter] = useState(INDUSTRY_ALL);
  const [tierFilter, setTierFilter] = useState<'' | 'standard' | 'premium'>('');

  const projectId = project?.id || '';

  // Translate the sentinel back to undefined so the API sees no filter
  const industryParam = industryFilter === INDUSTRY_ALL ? undefined : industryFilter;

  // Remote data
  const { data: templates = [], isLoading: templatesLoading } = useFilteredTemplates({
    industry: industryParam,
    tier: tierFilter || undefined,
  });
  const {
    data: existingConfig,
    isLoading: configLoading,
    isError: configMissing,
  } = useScoringConfig(projectId, open);
  const { data: llmConfig } = useLlmConfig();
  const { data: history = [], isLoading: historyLoading } = useScoringConfigHistory(
    projectId,
    open && activeTab === 'history',
  );

  const saveMutation = useSaveScoringConfig(projectId);
  const rollbackMutation = useRollbackScoringConfig(projectId);

  // Local form state
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [effectiveRules, setEffectiveRules] = useState<ScoringRule[]>([]);
  const [thresholdBlocker, setThresholdBlocker] = useState(3);
  const [thresholdRefinement, setThresholdRefinement] = useState(7);
  const [ruleEngineWeight, setRuleEngineWeight] = useState(0.5);
  const [llmModel, setLlmModel] = useState(LLM_MODEL_DEFAULT_SENTINEL);
  const [llmMaxTokens, setLlmMaxTokens] = useState(1500);
  const [llmConfidenceThreshold, setLlmConfidenceThreshold] = useState(70);
  const [seeded, setSeeded] = useState(false);

  // Seed local state once config arrives
  if (open && !seeded && !configLoading && existingConfig) {
    setSelectedTemplateId(existingConfig.templateId);
    setThresholdBlocker(existingConfig.thresholdBlocker);
    setThresholdRefinement(existingConfig.thresholdRefinement);
    setRuleEngineWeight(existingConfig.ruleEngineWeight);
    setLlmModel(existingConfig.llmModel || LLM_MODEL_DEFAULT_SENTINEL);
    setLlmMaxTokens(existingConfig.llmMaxTokens);
    setLlmConfidenceThreshold(existingConfig.llmConfidenceThreshold);
    setSeeded(true);
  }

  // Seed rules when template list arrives
  if (open && seeded && selectedTemplateId && effectiveRules.length === 0 && templates.length > 0) {
    const tpl = templates.find((t) => t.id === selectedTemplateId);
    if (tpl) {
      const overrides = existingConfig?.ruleOverrides;
      if (overrides && overrides.length > 0) {
        setEffectiveRules(overrides);
      } else {
        setEffectiveRules(tpl.rules.map((r) => ({ ...r })));
      }
    }
  }

  // Reset seeded state when closed
  if (!open && seeded) {
    setSeeded(false);
    setEffectiveRules([]);
    setActiveTab('rules');
  }

  const handleTemplateChange = (templateId: string, baseRules: ScoringRule[]) => {
    setSelectedTemplateId(templateId);
    setEffectiveRules(baseRules.map((r) => ({ ...r })));
  };

  const handleRuleToggle = (ruleId: string) => {
    setEffectiveRules((prev) =>
      prev.map((r) => (r.id === ruleId ? { ...r, enabled: !r.enabled } : r)),
    );
  };

  const handleSave = async () => {
    if (!selectedTemplateId) {
      toast.error('Please select a scoring template first.');
      return;
    }
    if (thresholdBlocker >= thresholdRefinement) {
      toast.error('Blocker threshold must be lower than Refinement threshold.');
      return;
    }

    const selectedTemplate = templates.find((t) => t.id === selectedTemplateId);
    const baseRules = selectedTemplate?.rules ?? [];
    const rulesChanged =
      JSON.stringify(effectiveRules.map((r) => ({ id: r.id, enabled: r.enabled }))) !==
      JSON.stringify(baseRules.map((r) => ({ id: r.id, enabled: r.enabled })));

    const payload: UpsertScoringConfigPayload = {
      templateId: selectedTemplateId,
      ruleOverrides: rulesChanged ? effectiveRules : null,
      thresholdBlocker,
      thresholdRefinement,
      ruleEngineWeight,
      llmAdjustmentWeight: Math.round((1 - ruleEngineWeight) * 100) / 100,
      llmModel: llmModel === LLM_MODEL_DEFAULT_SENTINEL ? undefined : llmModel || undefined,
      llmMaxTokens,
      llmConfidenceThreshold,
      changeSummary: changeSummary.trim() || undefined,
    };

    try {
      await saveMutation.mutateAsync({ payload, isNew: configMissing });
      toast.success(configMissing ? 'Scoring config created' : 'Scoring config updated');
      setChangeSummary('');
      onClose();
    } catch {
      toast.error('Failed to save configuration');
    }
  };

  const handleRollback = async (versionId: string, versionNumber: number) => {
    if (!confirm(`Roll back to version ${versionNumber}?`)) return;
    try {
      await rollbackMutation.mutateAsync(versionId);
      toast.success(`Rolled back to version ${versionNumber}`);
      setSeeded(false); // Refetch
    } catch {
      toast.error('Rollback failed');
    }
  };

  const isLoading = templatesLoading || configLoading;
  const llmModels = buildLlmModelOptions(llmConfig);

  return (
    <Sheet open={open} onOpenChange={(val) => !val && onClose()}>
      <SheetContent side="right" className="w-full sm:w-[540px] md:w-[620px] sm:max-w-none border-l border-border bg-background p-0 flex flex-col shadow-2xl">
        <SheetHeader className="p-6 border-b border-border bg-muted/20">
          <SheetTitle className="text-xl font-semibold text-foreground flex items-center gap-3">
            <span className="p-2 bg-emerald-500/10 text-emerald-500 rounded-md">
              <BarChart2 className="w-5 h-5" />
            </span>
            Scoring Config
            <span className="text-xs font-bold px-1.5 py-0.5 rounded bg-muted text-muted-foreground">{project?.projectKey}</span>
          </SheetTitle>
          <SheetDescription className="text-muted-foreground mt-2">
            Define how requirement scores are calculated for this project.
          </SheetDescription>

          <div className="flex gap-1 mt-4 border-b border-border -mb-6 pb-0">
            <TabButton tab="rules" active={activeTab === 'rules'} icon={ListChecks} label="Scoring Rules" onClick={setActiveTab} />
            <TabButton tab="advanced" active={activeTab === 'advanced'} icon={Settings2} label="Advanced" onClick={setActiveTab} />
            <TabButton tab="history" active={activeTab === 'history'} icon={History} label="History" onClick={setActiveTab} />
          </div>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto p-6 space-y-8">
          {isLoading ? (
            <div className="h-40 flex items-center justify-center text-muted-foreground gap-2">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading configuration…
            </div>
          ) : activeTab === 'rules' ? (
            <div className="space-y-8">
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-foreground uppercase tracking-wider">1. Choose Template</h3>

                {/* Filter bar */}
                <div className="flex items-center gap-2 flex-wrap">
                  <Filter className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
                  <Select value={industryFilter} onValueChange={setIndustryFilter}>
                    <SelectTrigger aria-label="Industry" className="h-7 text-xs w-44">
                      <SelectValue placeholder="All Industries" />
                    </SelectTrigger>
                    <SelectContent>
                      {INDUSTRY_OPTIONS.map((o) => (
                        <SelectItem key={o.value} value={o.value} className="text-xs">{o.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <div className="flex items-center rounded-lg border border-border bg-muted/20 p-0.5 gap-0.5">
                    {(['', 'standard', 'premium'] as const).map((t) => (
                      <button
                        key={t}
                        onClick={() => setTierFilter(t)}
                        className={cn(
                          'px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider rounded-md transition-colors',
                          tierFilter === t
                            ? 'bg-background text-foreground shadow-sm'
                            : 'text-muted-foreground hover:text-foreground',
                        )}
                      >
                        {t === '' ? 'All' : t === 'premium' ? '★ Premium' : 'Standard'}
                      </button>
                    ))}
                  </div>
                </div>

                {templates.length === 0 && !templatesLoading ? (
                  <p className="text-xs text-muted-foreground text-center py-6 border border-dashed border-border rounded-lg">
                    No templates match the selected filters.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {templates.map((t) => (
                      <TemplateCard key={t.id} template={t} selected={t.id === selectedTemplateId} onSelect={() => handleTemplateChange(t.id, t.rules)} />
                    ))}
                  </div>
                )}
              </div>

              {effectiveRules.length > 0 && (
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold text-foreground uppercase tracking-wider">2. Enable / Disable Rules</h3>
                  <div className="space-y-2">
                    {effectiveRules.map((rule) => (
                      <RuleRow key={rule.id} rule={rule} onToggle={() => handleRuleToggle(rule.id)} />
                    ))}
                  </div>
                </div>
              )}

              {effectiveRules.length > 0 && (
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold text-foreground uppercase tracking-wider">3. Dry-Run Test</h3>
                  <TestPanel projectId={projectId} rules={effectiveRules} />
                </div>
              )}
            </div>
          ) : activeTab === 'advanced' ? (
            <div className="space-y-8">
              <div className="space-y-4">
                <h3 className="text-sm font-semibold text-foreground uppercase tracking-wider">Score Thresholds</h3>
                <div className="grid grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <span id="blocker-label" className="text-xs text-muted-foreground uppercase tracking-wider">Blocker (0–9)</span>
                    <div className="flex items-center gap-3">
                      <Slider min={0} max={9} step={1} aria-labelledby="blocker-label" value={[thresholdBlocker]} onValueChange={([v]) => setThresholdBlocker(v)} className="flex-1" />
                      <span className="w-6 text-center text-sm font-bold text-foreground">{thresholdBlocker}</span>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <span id="refinement-label" className="text-xs text-muted-foreground uppercase tracking-wider">Refinement (0–9)</span>
                    <div className="flex items-center gap-3">
                      <Slider min={0} max={9} step={1} aria-labelledby="refinement-label" value={[thresholdRefinement]} onValueChange={([v]) => setThresholdRefinement(v)} className="flex-1" />
                      <span className="w-6 text-center text-sm font-bold text-foreground">{thresholdRefinement}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <h3 className="text-sm font-semibold text-foreground uppercase tracking-wider">Hybrid Weights</h3>
                <div className="space-y-3">
                <div className="space-y-4">
                  <div className="flex justify-between items-center">
                    <span id="rule-weight-label" className="text-xs text-muted-foreground uppercase tracking-wider">Rule Engine Weight</span>
                    <span className="text-sm font-bold text-foreground">{Math.round(ruleEngineWeight * 100)}%</span>
                  </div>
                  <Slider min={0} max={100} step={5} aria-labelledby="rule-weight-label" value={[Math.round(ruleEngineWeight * 100)]} onValueChange={([v]) => setRuleEngineWeight(v / 100)} />
                  
                  <div className="grid grid-cols-2 gap-2 text-xs pt-2">
                    <div className="p-3 rounded-lg border border-border bg-muted/20 text-center">
                      <p className="text-muted-foreground font-medium uppercase tracking-tight">Rule Engine</p>
                      <p className="text-lg font-bold text-foreground mt-1">{Math.round(ruleEngineWeight * 100)}%</p>
                    </div>
                    <div className="p-3 rounded-lg border border-border bg-muted/20 text-center">
                      <p className="text-muted-foreground font-medium uppercase tracking-tight">LLM Adjustment</p>
                      <p className="text-lg font-bold text-foreground mt-1">{Math.round((1 - ruleEngineWeight) * 100)}%</p>
                    </div>
                  </div>
                </div>
                </div>
              </div>

              <div className="space-y-4">
                <h3 className="text-sm font-semibold text-foreground uppercase tracking-wider">LLM Settings</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="llm-model" className="text-xs text-muted-foreground uppercase tracking-wider">Model</Label>
                    <Select value={llmModel} onValueChange={setLlmModel}>
                      <SelectTrigger id="llm-model" className="h-9 text-sm"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {llmModels.map((m) => (<SelectItem key={m.value} value={m.value} className="text-xs">{m.label}</SelectItem>))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="llm-max-tokens" className="text-xs text-muted-foreground uppercase tracking-wider">Max Tokens</Label>
                    <Input id="llm-max-tokens" type="number" min={500} max={4000} step={100} value={llmMaxTokens} onChange={(e) => setLlmMaxTokens(Number(e.target.value))} className="h-9 text-sm" />
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="flex justify-between items-center">
                    <span id="confidence-label" className="text-xs text-muted-foreground uppercase tracking-wider">Confidence Threshold</span>
                    <span className="text-sm font-bold text-foreground">{llmConfidenceThreshold}%</span>
                  </div>
                  <Slider min={0} max={100} step={5} aria-labelledby="confidence-label" value={[llmConfidenceThreshold]} onValueChange={([v]) => setLlmConfidenceThreshold(v)} />
                  <p className="text-[10px] text-muted-foreground italic">
                    Determines the minimum confidence score required from the LLM to apply its adjustment.
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {historyLoading ? (
                <div className="flex items-center justify-center h-40 text-muted-foreground gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Loading…</div>
              ) : history.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-10 border border-dashed border-border rounded-lg">No version history.</p>
              ) : (
                history.map((v) => (
                  <div key={v.id} className={cn('flex items-start gap-4 p-4 rounded-xl border transition-colors', v.isCurrent ? 'border-blue-500/40 bg-blue-500/5' : 'border-border bg-card hover:bg-muted/20')}>
                    <div className="flex-shrink-0 mt-0.5"><span className={cn('text-xs font-bold px-2 py-1 rounded-full', v.isCurrent ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/30' : 'bg-muted text-muted-foreground border border-border')}>v{v.versionNumber}</span></div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-foreground">{v.changeSummary || 'No summary'}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">{formatRelative(new Date(v.createdAt), new Date())}{v.changedBy && ` · by ${v.changedBy}`}</p>
                    </div>
                    {!v.isCurrent && (
                      <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => handleRollback(v.id, v.versionNumber)}>Restore</Button>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        <SheetFooter className="p-6 border-t border-border bg-muted/20">
          <div className="flex flex-col w-full gap-4">
            <div className="space-y-2">
              <Label htmlFor="change-summary" className="text-xs text-muted-foreground uppercase tracking-wider">Change Summary (optional)</Label>
              <Input id="change-summary" placeholder="e.g. Adjusted thresholds for better precision" value={changeSummary} onChange={(e) => setChangeSummary(e.target.value)} className="h-9 text-sm" />
            </div>
            <div className="flex justify-end gap-3">
              <Button variant="ghost" onClick={onClose} className="font-semibold">Cancel</Button>
              <Button onClick={handleSave} disabled={saveMutation.isPending || isLoading} className="bg-blue-600 hover:bg-blue-700 text-white font-semibold">
                {saveMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                Save Configuration
              </Button>
            </div>
          </div>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
