import { useEffect, useState } from 'react';
import { Plus, Trash2, Loader2, GripVertical, ToggleLeft, ToggleRight, X } from 'lucide-react';
import { toast } from 'sonner';
import {
  Sheet,
  SheetContent,
  SheetTitle,
} from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { useUpdateTemplate } from '@/hooks/useScoringConfig';
import type { ScoringTemplate, ScoringRule, RuleConditionField, RuleConditionOperator } from '@/types/scoring-config.types';
import { cn } from '@/utils/cn';

const FIELDS: { value: RuleConditionField; label: string }[] = [
  { value: 'title', label: 'Title' },
  { value: 'description', label: 'Description' },
  { value: 'businessValue', label: 'Business Value' },
  { value: 'acceptanceCriteria', label: 'Acceptance Criteria' },
  { value: 'constraints', label: 'Constraints' },
];

const OPERATORS: { value: RuleConditionOperator; label: string }[] = [
  { value: 'contains', label: 'contains' },
  { value: 'equals', label: 'equals' },
  { value: 'greaterThan', label: '> length' },
  { value: 'lessThan', label: '< length' },
];

interface Props {
  open: boolean;
  template: ScoringTemplate | null;
  readOnly?: boolean;
  onClose: () => void;
}

export function RuleBuilderSheet({ open, template, readOnly, onClose }: Props) {
  const updateMutation = useUpdateTemplate();
  const [rules, setRules] = useState<ScoringRule[]>([]);
  const isDirty = JSON.stringify(rules) !== JSON.stringify(template?.rules ?? []);

  useEffect(() => {
    if (open && template) {
      setRules(JSON.parse(JSON.stringify(template.rules ?? [])));
    }
  }, [open, template]);

  const addRule = () => {
    const newRule: ScoringRule = {
      id: crypto.randomUUID(),
      name: 'New Rule',
      enabled: true,
      condition: { field: 'title', operator: 'contains', value: '' },
      points: 1,
    };
    setRules((prev) => [...prev, newRule]);
  };

  const updateRule = (id: string, patch: Partial<ScoringRule>) =>
    setRules((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  const updateCondition = (
    id: string,
    patch: Partial<ScoringRule['condition']>,
  ) =>
    setRules((prev) =>
      prev.map((r) => (r.id === id ? { ...r, condition: { ...r.condition, ...patch } } : r)),
    );

  const removeRule = (id: string) =>
    setRules((prev) => prev.filter((r) => r.id !== id));

  const toggleRule = (id: string) =>
    setRules((prev) => prev.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r)));

  const totalPoints = rules.filter((r) => r.enabled).reduce((s, r) => s + r.points, 0);

  const handleSave = () => {
    if (!template) return;
    updateMutation.mutate(
      { id: template.id, payload: { rules } },
      {
        onSuccess: () => {
          toast.success('Rules saved');
          onClose();
        },
        onError: () => toast.error('Failed to save rules'),
      },
    );
  };

  const sheetClassName = 'flex w-full flex-col overflow-hidden p-0 sm:max-w-2xl';

  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
      <SheetContent className={sheetClassName} side="right" hideCloseButton>
        <SheetTitle className="sr-only">Rule Builder</SheetTitle>

        {/* ── Sticky Header ── */}
        <div className="sticky top-0 z-10 shrink-0 border-b bg-background px-5 pt-5 pb-4">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold text-foreground">
                  {readOnly ? 'View Rules' : 'Rule Builder'}
                </h2>
                {template && (
                  <Badge variant="secondary" className="text-xs font-semibold">
                    {template.name}
                  </Badge>
                )}
                {template?.isBuiltin && (
                  <Badge variant="outline" className="text-[10px] font-bold px-1.5 py-0 border-blue-300 text-blue-600 dark:text-blue-400">
                    BUILT-IN
                  </Badge>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                Configure scoring rules. Each rule evaluates a ticket field and awards points when the condition matches.
              </p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 shrink-0 rounded-full border border-violet-200 text-violet-600 hover:bg-violet-50 hover:text-violet-700 dark:border-violet-800 dark:text-violet-400 dark:hover:bg-violet-950"
              onClick={onClose}
              aria-label="Close drawer"
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>

        {/* ── Scrollable Body ── */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
          {/* Score summary bar */}
          <div className="flex items-center justify-between bg-muted/50 rounded-xl px-4 py-2.5 border border-border">
            <span className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
              Active Rules
            </span>
            <div className="flex items-center gap-3">
              <span className="text-xs text-muted-foreground">
                {rules.filter((r) => r.enabled).length}/{rules.length} enabled
              </span>
              <Badge className="font-mono font-bold text-xs bg-violet-600 text-white">
                {totalPoints} pts max
              </Badge>
            </div>
          </div>

          {/* Rule cards */}
          <div className="space-y-3">
            {rules.length === 0 && (
              <div className="text-center py-12 text-muted-foreground text-sm">
                No rules yet. Click "Add Rule" to get started.
              </div>
            )}

            {rules.map((rule, idx) => (
              <RuleCard
                key={rule.id}
                rule={rule}
                index={idx}
                readOnly={readOnly}
                onUpdate={(patch) => updateRule(rule.id, patch)}
                onUpdateCondition={(patch) => updateCondition(rule.id, patch)}
                onRemove={() => removeRule(rule.id)}
                onToggle={() => toggleRule(rule.id)}
              />
            ))}
          </div>

          {!readOnly && (
            <Button
              variant="outline"
              size="sm"
              onClick={addRule}
              className="w-full h-9 border-dashed text-muted-foreground hover:text-foreground font-semibold"
            >
              <Plus className="w-4 h-4 mr-2" />
              Add Rule
            </Button>
          )}
        </div>

        {/* ── Sticky Footer ── */}
        <div className="sticky bottom-0 z-10 shrink-0 border-t bg-background px-5 py-3">
          <div className="flex items-center justify-end gap-2">
            {readOnly ? (
              <Button size="sm" onClick={onClose} className="text-xs font-semibold bg-violet-600 hover:bg-violet-700 text-white">
                Close
              </Button>
            ) : (
              <>
                <Button variant="ghost" size="sm" onClick={onClose} disabled={updateMutation.isPending} className="text-xs font-medium">
                  Cancel
                </Button>
                <Button
                  size="sm"
                  onClick={handleSave}
                  disabled={updateMutation.isPending || !isDirty}
                  className="text-xs font-semibold bg-violet-600 hover:bg-violet-700 text-white"
                >
                  {updateMutation.isPending && <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />}
                  Save Rules
                </Button>
              </>
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

interface RuleCardProps {
  rule: ScoringRule;
  index: number;
  readOnly?: boolean;
  onUpdate: (patch: Partial<ScoringRule>) => void;
  onUpdateCondition: (patch: Partial<ScoringRule['condition']>) => void;
  onRemove: () => void;
  onToggle: () => void;
}

function RuleCard({ rule, index, readOnly, onUpdate, onUpdateCondition, onRemove, onToggle }: RuleCardProps) {
  return (
    <div
      className={cn(
        'rounded-xl border bg-card p-4 space-y-3 transition-opacity',
        !rule.enabled && 'opacity-50',
      )}
    >
      {/* Row 1: drag handle, name, toggle, delete */}
      <div className="flex items-center gap-2">
        {!readOnly && (
          <GripVertical className="w-4 h-4 text-muted-foreground/40 shrink-0 cursor-grab" />
        )}
        <span className="text-[10px] font-bold text-muted-foreground/50 uppercase tracking-widest w-5 shrink-0">
          #{index + 1}
        </span>
        <Input
          value={rule.name}
          disabled={readOnly}
          onChange={(e) => onUpdate({ name: e.target.value })}
          className="h-8 text-sm font-semibold bg-background flex-1 min-w-0"
          placeholder="Rule name"
        />
        <button
          onClick={onToggle}
          disabled={readOnly}
          className={cn("text-muted-foreground hover:text-foreground transition-colors shrink-0", readOnly && "cursor-default hover:text-muted-foreground")}
          title={rule.enabled ? 'Disable rule' : 'Enable rule'}
        >
          {rule.enabled ? (
            <ToggleRight className={cn("w-5 h-5 text-emerald-500", readOnly && "opacity-80")} />
          ) : (
            <ToggleLeft className="w-5 h-5" />
          )}
        </button>
        {!readOnly && (
          <button
            onClick={onRemove}
            className="text-muted-foreground hover:text-red-500 transition-colors shrink-0"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Row 2: condition fields */}
      <div className="grid grid-cols-3 gap-2">
        <div className="space-y-1">
          <Label className="text-[10px] uppercase tracking-wider text-muted-foreground">Field</Label>
          <Select
            value={rule.condition.field}
            disabled={readOnly}
            onValueChange={(v) => onUpdateCondition({ field: v as RuleConditionField })}
          >
            <SelectTrigger className="h-8 text-xs bg-background">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {FIELDS.map((f) => (
                <SelectItem key={f.value} value={f.value} className="text-xs">
                  {f.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1">
          <Label className="text-[10px] uppercase tracking-wider text-muted-foreground">Operator</Label>
          <Select
            value={rule.condition.operator}
            disabled={readOnly}
            onValueChange={(v) => onUpdateCondition({ operator: v as RuleConditionOperator })}
          >
            <SelectTrigger className="h-8 text-xs bg-background">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {OPERATORS.map((o) => (
                <SelectItem key={o.value} value={o.value} className="text-xs">
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1">
          <Label className="text-[10px] uppercase tracking-wider text-muted-foreground">
            {rule.condition.operator === 'greaterThan' || rule.condition.operator === 'lessThan'
              ? 'Length'
              : 'Value'}
          </Label>
          <Input
            value={rule.condition.value}
            disabled={readOnly}
            onChange={(e) => onUpdateCondition({ value: e.target.value })}
            className="h-8 text-xs bg-background"
            placeholder={
              rule.condition.operator === 'greaterThan' || rule.condition.operator === 'lessThan'
                ? '50'
                : 'match text...'
            }
          />
        </div>
      </div>

      {/* Row 3: points */}
      <div className="flex items-center gap-3">
        <Label className="text-[10px] uppercase tracking-wider text-muted-foreground shrink-0">
          Points
        </Label>
        <div className="flex items-center gap-1.5">
          {!readOnly && (
            <Button
              variant="outline"
              size="icon"
              className="h-7 w-7 text-xs font-bold"
              onClick={() => onUpdate({ points: Math.max(1, rule.points - 1) })}
              disabled={rule.points <= 1}
            >
              −
            </Button>
          )}
          <span className="w-8 text-center text-sm font-bold font-mono text-foreground">
            {rule.points}
          </span>
          {!readOnly && (
            <Button
              variant="outline"
              size="icon"
              className="h-7 w-7 text-xs font-bold"
              onClick={() => onUpdate({ points: Math.min(9, rule.points + 1) })}
              disabled={rule.points >= 9}
            >
              +
            </Button>
          )}
        </div>
        <span className="text-xs text-muted-foreground">/ 9 max</span>
      </div>
    </div>
  );
}
