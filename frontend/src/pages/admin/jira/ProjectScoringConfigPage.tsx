import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import {
  ArrowLeft,
  Save,
  RotateCcw,
  FlaskConical,
  History,
  Settings2,
  ListChecks,
  ChevronRight,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  BarChart2,
  ToggleLeft,
  ToggleRight,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Slider } from '@/components/ui/slider';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/utils/cn';
import { formatRelative } from 'date-fns';
import {
  useTemplates,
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
};

import type { LlmConfig } from '@/hooks/useSettings';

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

// ── Sub-components ────────────────────────────────────────────────────────────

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
        'flex items-center gap-2 px-4 py-2.5 text-xs font-bold uppercase tracking-wider border-b-2 transition-colors',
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

// ── Template Card ─────────────────────────────────────────────────────────────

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
          <div className="flex items-center gap-2">
            <span className="font-semibold text-sm text-foreground">{template.name}</span>
            {template.isBuiltin && (
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded border border-purple-500/30 bg-purple-500/10 text-purple-600 dark:text-purple-400 uppercase tracking-wider">
                Built-in
              </span>
            )}
          </div>
          <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{template.description}</p>
          <p className="text-xs text-muted-foreground mt-2">{template.rules.length} rules</p>
        </div>
        {selected && <CheckCircle2 className="w-4 h-4 text-blue-500 flex-shrink-0 mt-0.5" />}
      </div>
    </button>
  );
}

// ── Rules Display ─────────────────────────────────────────────────────────────

function RuleRow({
  rule,
  onToggle,
}: {
  rule: ScoringRule;
  onToggle: () => void;
}) {
  return (
    <div
      className={cn(
        'flex items-center gap-3 p-3 rounded-lg border transition-opacity',
        rule.enabled ? 'border-border bg-card' : 'border-border/50 bg-muted/20 opacity-60',
      )}
    >
      <button onClick={onToggle} className="flex-shrink-0 text-muted-foreground hover:text-foreground transition-colors">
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
          <span className="font-mono text-foreground/80">
            {FIELD_LABELS[rule.condition.field] ?? rule.condition.field}
          </span>{' '}
          <span className="font-mono text-blue-600 dark:text-blue-400">
            {OPERATOR_LABELS[rule.condition.operator] ?? rule.condition.operator}
          </span>{' '}
          <span className="font-mono text-foreground/80">"{rule.condition.value}"</span>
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

// ── Test Panel ────────────────────────────────────────────────────────────────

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
            Run the proposed rules against the last 10 scored tickets — no DB writes.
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
              No previously-scored tickets found in this project.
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

// ── Scoring Rules Tab ─────────────────────────────────────────────────────────

function ScoringRulesTab({
  projectId,
  templates,
  selectedTemplateId,
  effectiveRules,
  onTemplateChange,
  onRuleToggle,
}: {
  projectId: string;
  templates: ScoringTemplate[];
  selectedTemplateId: string;
  effectiveRules: ScoringRule[];
  onTemplateChange: (templateId: string, rules: ScoringRule[]) => void;
  onRuleToggle: (ruleId: string) => void;
}) {
  return (
    <div className="space-y-8">
      {/* Template selection */}
      <div className="space-y-3">
        <div>
          <h3 className="text-sm font-semibold text-foreground uppercase tracking-wider">
            1. Choose Scoring Template
          </h3>
          <p className="text-xs text-muted-foreground mt-1">
            The template defines the base scoring rules and LLM prompt. You can toggle individual rules below.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {templates.map((t) => (
            <TemplateCard
              key={t.id}
              template={t}
              selected={t.id === selectedTemplateId}
              onSelect={() => onTemplateChange(t.id, t.rules)}
            />
          ))}
        </div>
      </div>

      {/* Rule toggles */}
      {effectiveRules.length > 0 && (
        <div className="space-y-3">
          <div>
            <h3 className="text-sm font-semibold text-foreground uppercase tracking-wider">
              2. Enable / Disable Rules
            </h3>
            <p className="text-xs text-muted-foreground mt-1">
              Toggle individual rules without changing the base template. Disabled rules are excluded from scoring.
            </p>
          </div>
          <div className="space-y-2">
            {effectiveRules.map((rule) => (
              <RuleRow key={rule.id} rule={rule} onToggle={() => onRuleToggle(rule.id)} />
            ))}
          </div>
        </div>
      )}

      {/* Test panel */}
      {effectiveRules.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-foreground uppercase tracking-wider">
            3. Dry-Run Test
          </h3>
          <TestPanel projectId={projectId} rules={effectiveRules} />
        </div>
      )}
    </div>
  );
}

// ── Advanced Config Tab ───────────────────────────────────────────────────────

function AdvancedConfigTab({
  thresholdBlocker,
  thresholdRefinement,
  ruleEngineWeight,
  llmModel,
  llmMaxTokens,
  llmConfidenceThreshold,
  llmModels,
  onChange,
}: {
  thresholdBlocker: number;
  thresholdRefinement: number;
  ruleEngineWeight: number;
  llmModel: string;
  llmMaxTokens: number;
  llmConfidenceThreshold: number;
  llmModels: { value: string; label: string }[];
  onChange: (patch: Partial<{
    thresholdBlocker: number;
    thresholdRefinement: number;
    ruleEngineWeight: number;
    llmModel: string;
    llmMaxTokens: number;
    llmConfidenceThreshold: number;
  }>) => void;
}) {
  const llmWeight = Math.round((1 - ruleEngineWeight) * 100) / 100;

  return (
    <div className="space-y-8">
      {/* Score thresholds */}
      <div className="space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-foreground uppercase tracking-wider">
            Score Thresholds
          </h3>
          <p className="text-xs text-muted-foreground mt-1">
            Scores below Blocker are rejected. Scores between Blocker and Refinement trigger a revision suggestion.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-6">
          <div className="space-y-2">
            <Label className="text-xs text-muted-foreground uppercase tracking-wider">
              Blocker Threshold (0–9)
            </Label>
            <div className="flex items-center gap-3">
              <Slider
                min={0}
                max={9}
                step={1}
                value={[thresholdBlocker]}
                onValueChange={([v]) => onChange({ thresholdBlocker: v })}
                className="flex-1"
              />
              <span className="w-6 text-center text-sm font-bold text-foreground">{thresholdBlocker}</span>
            </div>
            <p className="text-[10px] text-muted-foreground">Tickets below this score are blocked.</p>
          </div>
          <div className="space-y-2">
            <Label className="text-xs text-muted-foreground uppercase tracking-wider">
              Refinement Threshold (0–9)
            </Label>
            <div className="flex items-center gap-3">
              <Slider
                min={0}
                max={9}
                step={1}
                value={[thresholdRefinement]}
                onValueChange={([v]) => onChange({ thresholdRefinement: v })}
                className="flex-1"
              />
              <span className="w-6 text-center text-sm font-bold text-foreground">{thresholdRefinement}</span>
            </div>
            <p className="text-[10px] text-muted-foreground">Tickets below this need refinement.</p>
          </div>
        </div>
        {thresholdBlocker >= thresholdRefinement && (
          <div className="flex items-center gap-2 p-3 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400 text-xs">
            <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
            Blocker threshold must be lower than Refinement threshold.
          </div>
        )}
      </div>

      {/* Hybrid weights */}
      <div className="space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-foreground uppercase tracking-wider">
            Hybrid Scoring Weights
          </h3>
          <p className="text-xs text-muted-foreground mt-1">
            Final score = (Rule Engine × {Math.round(ruleEngineWeight * 100)}%) + (LLM × {Math.round(llmWeight * 100)}%). Must sum to 100%.
          </p>
        </div>
        <div className="space-y-3">
          <div className="space-y-2">
            <div className="flex justify-between items-center">
              <Label className="text-xs text-muted-foreground uppercase tracking-wider">
                Rule Engine Weight
              </Label>
              <span className="text-sm font-bold text-foreground">{Math.round(ruleEngineWeight * 100)}%</span>
            </div>
            <Slider
              min={0}
              max={100}
              step={5}
              value={[Math.round(ruleEngineWeight * 100)]}
              onValueChange={([v]) => onChange({ ruleEngineWeight: v / 100 })}
            />
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="p-3 rounded-lg border border-border bg-muted/20 text-center">
              <p className="text-muted-foreground">Rule Engine</p>
              <p className="text-lg font-bold text-foreground mt-1">{Math.round(ruleEngineWeight * 100)}%</p>
            </div>
            <div className="p-3 rounded-lg border border-border bg-muted/20 text-center">
              <p className="text-muted-foreground">LLM Adjustment</p>
              <p className="text-lg font-bold text-foreground mt-1">{Math.round(llmWeight * 100)}%</p>
            </div>
          </div>
        </div>
      </div>

      {/* LLM settings */}
      <div className="space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-foreground uppercase tracking-wider">
            LLM Settings
          </h3>
          <p className="text-xs text-muted-foreground mt-1">
            Controls the model and confidence threshold used for the LLM scoring pass.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label className="text-xs text-muted-foreground uppercase tracking-wider">Model</Label>
            <Select value={llmModel} onValueChange={(v) => onChange({ llmModel: v })}>
              <SelectTrigger className="h-9 text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {llmModels.map((m) => (
                  <SelectItem key={m.value} value={m.value} className="text-xs">
                    {m.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label className="text-xs text-muted-foreground uppercase tracking-wider">
              Max Tokens
            </Label>
            <Input
              type="number"
              min={500}
              max={4000}
              step={100}
              value={llmMaxTokens}
              onChange={(e) => onChange({ llmMaxTokens: Number(e.target.value) })}
              className="h-9 text-sm"
            />
          </div>
        </div>
        <div className="space-y-2">
          <div className="flex justify-between items-center">
            <Label className="text-xs text-muted-foreground uppercase tracking-wider">
              LLM Confidence Threshold
            </Label>
            <span className="text-sm font-bold text-foreground">{llmConfidenceThreshold}%</span>
          </div>
          <Slider
            min={0}
            max={100}
            step={5}
            value={[llmConfidenceThreshold]}
            onValueChange={([v]) => onChange({ llmConfidenceThreshold: v })}
          />
          <p className="text-[10px] text-muted-foreground">
            LLM adjustment is ignored when the model's confidence is below this threshold.
          </p>
        </div>
      </div>
    </div>
  );
}

// ── History Tab ───────────────────────────────────────────────────────────────

function HistoryTab({
  projectId,
  versions,
  isLoading,
}: {
  projectId: string;
  versions: Parameters<typeof useScoringConfigHistory>[0] extends string
    ? import('@/types/scoring-config.types').ScoringConfigVersion[]
    : never;
  isLoading: boolean;
}) {
  const rollbackMutation = useRollbackScoringConfig(projectId);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-40 text-muted-foreground gap-2 text-sm">
        <Loader2 className="w-4 h-4 animate-spin" /> Loading history…
      </div>
    );
  }

  if (!versions || versions.length === 0) {
    return (
      <p className="text-sm text-muted-foreground text-center py-10 border border-dashed border-border rounded-lg">
        No version history yet. Save a configuration to start tracking changes.
      </p>
    );
  }

  const handleRollback = async (versionId: string, versionNumber: number) => {
    if (!confirm(`Roll back to version ${versionNumber}? This will create a new version restoring that snapshot.`)) return;
    try {
      await rollbackMutation.mutateAsync(versionId);
      toast.success(`Rolled back to version ${versionNumber}`);
    } catch {
      toast.error('Rollback failed');
    }
  };

  return (
    <div className="space-y-3">
      {versions.map((v) => (
        <div
          key={v.id}
          className={cn(
            'flex items-start gap-4 p-4 rounded-xl border transition-colors',
            v.isCurrent
              ? 'border-blue-500/40 bg-blue-500/5'
              : 'border-border bg-card hover:bg-muted/20',
          )}
        >
          <div className="flex-shrink-0 mt-0.5">
            <span
              className={cn(
                'text-xs font-bold px-2 py-1 rounded-full',
                v.isCurrent
                  ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/30'
                  : 'bg-muted text-muted-foreground border border-border',
              )}
            >
              v{v.versionNumber}
            </span>
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-foreground">
              {v.changeSummary || 'No summary'}
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">
              {formatRelative(new Date(v.createdAt), new Date())}
              {v.changedBy && ` · by ${v.changedBy}`}
            </p>
          </div>
          <div className="flex-shrink-0 flex items-center gap-2">
            {v.isCurrent ? (
              <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider">
                Current
              </span>
            ) : (
              <Button
                variant="outline"
                size="sm"
                className="h-7 text-xs"
                disabled={rollbackMutation.isPending}
                onClick={() => handleRollback(v.id, v.versionNumber)}
              >
                <RotateCcw className="w-3 h-3 mr-1" />
                Restore
              </Button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────

export function ProjectScoringConfigPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<Tab>('rules');
  const [changeSummary, setChangeSummary] = useState('');

  // Remote data
  const { data: templates = [], isLoading: templatesLoading } = useTemplates();
  const {
    data: existingConfig,
    isLoading: configLoading,
    isError: configMissing,
  } = useScoringConfig(projectId ?? '');
  const { data: llmConfig } = useLlmConfig();
  const { data: history = [], isLoading: historyLoading } = useScoringConfigHistory(
    projectId ?? '',
    activeTab === 'history',
  );

  const saveMutation = useSaveScoringConfig(projectId ?? '');

  // Local form state — seeded from server config once loaded
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [effectiveRules, setEffectiveRules] = useState<ScoringRule[]>([]);
  const [thresholdBlocker, setThresholdBlocker] = useState(3);
  const [thresholdRefinement, setThresholdRefinement] = useState(7);
  const [ruleEngineWeight, setRuleEngineWeight] = useState(0.5);
  const [llmModel, setLlmModel] = useState(LLM_MODEL_DEFAULT_SENTINEL);
  const [llmMaxTokens, setLlmMaxTokens] = useState(1500);
  const [llmConfidenceThreshold, setLlmConfidenceThreshold] = useState(70);
  const [seeded, setSeeded] = useState(false);

  // Seed local state once config arrives (only once)
  if (!seeded && !configLoading && existingConfig) {
    setSelectedTemplateId(existingConfig.templateId);
    setThresholdBlocker(existingConfig.thresholdBlocker);
    setThresholdRefinement(existingConfig.thresholdRefinement);
    setRuleEngineWeight(existingConfig.ruleEngineWeight);
    setLlmModel(existingConfig.llmModel || LLM_MODEL_DEFAULT_SENTINEL);
    setLlmMaxTokens(existingConfig.llmMaxTokens);
    setLlmConfidenceThreshold(existingConfig.llmConfidenceThreshold);
    setSeeded(true);
  }

  // Seed rules when template list arrives and we have a templateId
  if (seeded && selectedTemplateId && effectiveRules.length === 0 && templates.length > 0) {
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

  const handleTemplateChange = (templateId: string, baseRules: ScoringRule[]) => {
    setSelectedTemplateId(templateId);
    setEffectiveRules(baseRules.map((r) => ({ ...r })));
  };

  const handleRuleToggle = (ruleId: string) => {
    setEffectiveRules((prev) =>
      prev.map((r) => (r.id === ruleId ? { ...r, enabled: !r.enabled } : r)),
    );
  };

  const handleAdvancedChange = (
    patch: Partial<{
      thresholdBlocker: number;
      thresholdRefinement: number;
      ruleEngineWeight: number;
      llmModel: string;
      llmMaxTokens: number;
      llmConfidenceThreshold: number;
    }>,
  ) => {
    if (patch.thresholdBlocker !== undefined) setThresholdBlocker(patch.thresholdBlocker);
    if (patch.thresholdRefinement !== undefined) setThresholdRefinement(patch.thresholdRefinement);
    if (patch.ruleEngineWeight !== undefined) setRuleEngineWeight(patch.ruleEngineWeight);
    if (patch.llmModel !== undefined) setLlmModel(patch.llmModel);
    if (patch.llmMaxTokens !== undefined) setLlmMaxTokens(patch.llmMaxTokens);
    if (patch.llmConfidenceThreshold !== undefined) setLlmConfidenceThreshold(patch.llmConfidenceThreshold);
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
    } catch {
      toast.error('Failed to save configuration');
    }
  };

  const isLoading = templatesLoading || configLoading;

  if (!projectId) {
    return null;
  }

  return (
    <div className="flex flex-col gap-6 pb-8 max-w-[900px] mx-auto w-full px-4 sm:px-6 lg:px-8 mt-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate('/admin/jira')}
          className="text-muted-foreground hover:text-foreground -ml-2"
        >
          <ArrowLeft className="w-4 h-4 mr-1" />
          Back
        </Button>
        <ChevronRight className="w-4 h-4 text-muted-foreground" />
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
            Scoring Config
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5 font-mono">{projectId}</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-border -mb-2">
        <div className="flex gap-0">
          <TabButton tab="rules" active={activeTab === 'rules'} icon={ListChecks} label="Scoring Rules" onClick={setActiveTab} />
          <TabButton tab="advanced" active={activeTab === 'advanced'} icon={Settings2} label="Advanced" onClick={setActiveTab} />
          <TabButton tab="history" active={activeTab === 'history'} icon={History} label="History" onClick={setActiveTab} />
        </div>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center h-60 text-muted-foreground gap-2">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading configuration…
        </div>
      ) : (
        <>
          {/* Tab content */}
          <div className="min-h-[400px]">
            {activeTab === 'rules' && (
              <ScoringRulesTab
                projectId={projectId}
                templates={templates}
                selectedTemplateId={selectedTemplateId}
                effectiveRules={effectiveRules}
                onTemplateChange={handleTemplateChange}
                onRuleToggle={handleRuleToggle}
              />
            )}

            {activeTab === 'advanced' && (
              <AdvancedConfigTab
                thresholdBlocker={thresholdBlocker}
                thresholdRefinement={thresholdRefinement}
                ruleEngineWeight={ruleEngineWeight}
                llmModel={llmModel}
                llmMaxTokens={llmMaxTokens}
                llmConfidenceThreshold={llmConfidenceThreshold}
                llmModels={buildLlmModelOptions(llmConfig)}
                onChange={handleAdvancedChange}
              />
            )}

            {activeTab === 'history' && (
              <HistoryTab
                projectId={projectId}
                versions={history as any}
                isLoading={historyLoading}
              />
            )}
          </div>

          {/* Save footer (rules + advanced tabs) */}
          {activeTab !== 'history' && (
            <div className="flex items-center gap-3 pt-4 border-t border-border">
              <Input
                placeholder="Change summary (optional)…"
                value={changeSummary}
                onChange={(e) => setChangeSummary(e.target.value)}
                className="h-9 text-sm flex-1"
              />
              <Button
                onClick={handleSave}
                disabled={saveMutation.isPending || !selectedTemplateId || thresholdBlocker >= thresholdRefinement}
                className="h-9 bg-blue-600 hover:bg-blue-700 text-white flex-shrink-0"
              >
                {saveMutation.isPending ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <Save className="w-4 h-4 mr-2" />
                )}
                {configMissing ? 'Create Config' : 'Save Changes'}
              </Button>
            </div>
          )}

          {/* Stats bar when config exists */}
          {existingConfig && (
            <div className="flex flex-wrap gap-3 pt-2">
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <BarChart2 className="w-3.5 h-3.5" />
                <span>
                  Rule Engine <strong className="text-foreground">{Math.round(existingConfig.ruleEngineWeight * 100)}%</strong>
                  {' '}· LLM <strong className="text-foreground">{Math.round((1 - existingConfig.ruleEngineWeight) * 100)}%</strong>
                </span>
              </div>
              <span className="text-muted-foreground/40">·</span>
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                Blocker <strong className="text-foreground">&lt;{existingConfig.thresholdBlocker}</strong>
                {' '}· Refinement <strong className="text-foreground">&lt;{existingConfig.thresholdRefinement}</strong>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
