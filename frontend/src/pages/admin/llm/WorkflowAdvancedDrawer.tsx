import { useId } from 'react';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { Slider } from '@/components/ui/slider';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/utils/cn';
import type { WorkflowTuning } from '@/hooks/useSettings';
import { WORKFLOW_META, type WorkflowKey } from './workflows';

interface WorkflowAdvancedDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workflowKey: WorkflowKey;
  tuning: WorkflowTuning;
  onTuningChange: (tuning: WorkflowTuning) => void;
}

const PRESETS: Record<string, Partial<WorkflowTuning>> = {
  deterministic: { temperature: 0.05, topP: 0.9, frequencyPenalty: 0, presencePenalty: 0, responseMode: 'schema' as const, streaming: false },
  evaluator: { temperature: 0.1, topP: 1.0, frequencyPenalty: 0, presencePenalty: 0, responseMode: 'schema' as const, streaming: false },
  creative: { temperature: 0.35, topP: 1.0, frequencyPenalty: 0.1, presencePenalty: 0.1, responseMode: 'json' as const, streaming: false },
  conversational: { temperature: 0.5, topP: 1.0, frequencyPenalty: 0.3, presencePenalty: 0.2, responseMode: 'text' as const, streaming: true },
};

function tempColor(t: number) {
  if (t <= 0.2) return 'bg-emerald-500';
  if (t <= 0.5) return 'bg-amber-500';
  return 'bg-red-500';
}

export function WorkflowAdvancedDrawer({ open, onOpenChange, workflowKey, tuning, onTuningChange }: WorkflowAdvancedDrawerProps) {
  const meta = WORKFLOW_META[workflowKey];

  const update = (patch: Partial<WorkflowTuning>) => {
    onTuningChange({ ...tuning, ...patch });
  };

  const applyPreset = (preset: string) => {
    const values = PRESETS[preset];
    if (values) update(values);
  };

  const id = useId();
  const isSmartHelper = workflowKey === 'smartHelper';

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-lg overflow-y-auto">
        <SheetHeader className="px-6 pt-6 pb-4">
          <SheetTitle className="text-lg">{meta.label} — Advanced Settings</SheetTitle>
          <SheetDescription>{meta.description}</SheetDescription>
        </SheetHeader>

        <div className="px-6 pb-6 space-y-6">
          {workflowKey === 'requirementScoring' && (
            <div>
              <label htmlFor={`${id}-confidence`} className="text-sm font-medium">How sure the AI must be (%)</label>
              <Input
                id={`${id}-confidence`}
                aria-describedby={`${id}-confidence-help`}
                type="number"
                min={0}
                max={100}
                value={tuning.confidenceLimit ?? 70}
                onChange={(e) => update({ confidenceLimit: Math.min(100, Math.max(0, parseInt(e.target.value) || 0)) })}
                className="mt-1"
              />
              <p id={`${id}-confidence-help`} className="text-xs text-muted-foreground mt-1">
                If the AI is less sure about its correction, the score of the checks counts and a person reviews the ticket.
              </p>
            </div>
          )}

          {/* Preset buttons */}
          <div>
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Apply Preset</p>
            <div className="flex flex-wrap gap-2 mt-2">
              {Object.keys(PRESETS).map((p) => (
                <Button key={p} variant="outline" size="sm" className="text-xs capitalize" onClick={() => applyPreset(p)}>
                  {p}
                </Button>
              ))}
            </div>
          </div>

          <Separator />

          {/* Temperature */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <p id={`${id}-temperature`} className="text-sm font-medium">Temperature</p>
              <Badge variant="outline" className={cn('text-xs tabular-nums text-white border-0', tempColor(tuning.temperature))}>
                {tuning.temperature.toFixed(2)}
              </Badge>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-[10px] text-muted-foreground w-5">0.0</span>
              <Slider aria-labelledby={`${id}-temperature`} value={[tuning.temperature]} onValueChange={([v]) => update({ temperature: v })} min={0} max={1} step={0.01} className="flex-1" />
              <span className="text-[10px] text-muted-foreground w-5">1.0</span>
            </div>
          </div>

          {/* Max Tokens */}
          <div>
            <label htmlFor={`${id}-max-tokens`} className="text-sm font-medium">Max Tokens</label>
            <Input id={`${id}-max-tokens`} type="number" value={tuning.maxTokens} onChange={(e) => update({ maxTokens: parseInt(e.target.value) || 0 })} className="mt-1" />
            <p className="text-[10px] text-muted-foreground mt-1">Response length limit. Parsing ≈ 1024, Generation ≈ 4096.</p>
          </div>

          {/* Timeout */}
          <div>
            <label htmlFor={`${id}-timeout`} className="text-sm font-medium">Timeout (ms)</label>
            <Input id={`${id}-timeout`} type="number" value={tuning.timeoutMs} onChange={(e) => update({ timeoutMs: parseInt(e.target.value) || 0 })} className="mt-1" />
            <p className="text-[10px] text-muted-foreground mt-1">e.g. 15000 = 15s, 60000 = 60s</p>
          </div>

          {/* Top P */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <p id={`${id}-top-p`} className="text-sm font-medium">Top P</p>
              <span className="text-xs tabular-nums text-muted-foreground">{tuning.topP.toFixed(2)}</span>
            </div>
            <Slider aria-labelledby={`${id}-top-p`} value={[tuning.topP]} onValueChange={([v]) => update({ topP: v })} min={0} max={1} step={0.01} className="flex-1" />
          </div>

          {/* Frequency Penalty */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <p id={`${id}-frequency`} className="text-sm font-medium">Frequency Penalty</p>
              <span className="text-xs tabular-nums text-muted-foreground">{tuning.frequencyPenalty.toFixed(2)}</span>
            </div>
            <Slider aria-labelledby={`${id}-frequency`} value={[tuning.frequencyPenalty]} onValueChange={([v]) => update({ frequencyPenalty: v })} min={-2} max={2} step={0.01} />
          </div>

          {/* Presence Penalty */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <p id={`${id}-presence`} className="text-sm font-medium">Presence Penalty</p>
              <span className="text-xs tabular-nums text-muted-foreground">{tuning.presencePenalty.toFixed(2)}</span>
            </div>
            <Slider aria-labelledby={`${id}-presence`} value={[tuning.presencePenalty]} onValueChange={([v]) => update({ presencePenalty: v })} min={-2} max={2} step={0.01} />
          </div>

          <Separator />

          {/* Response Mode */}
          <div>
            <p id={`${id}-mode`} className="text-sm font-medium">Response Mode</p>
            <Select value={tuning.responseMode} onValueChange={(v) => update({ responseMode: v as 'text' | 'json' | 'schema' })}>
              <SelectTrigger aria-labelledby={`${id}-mode`} className="mt-1"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="text">Text</SelectItem>
                <SelectItem value="json">JSON</SelectItem>
                <SelectItem value="schema">Schema (Zod validated)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Streaming toggle — prominent for Smart Helper */}
          <div className={cn(
            'flex items-center justify-between rounded-lg border p-3',
            isSmartHelper ? 'border-violet-500/30 bg-violet-500/5' : '',
          )}>
            <div>
              <p className="text-sm font-medium">Streaming</p>
              <p className="text-[11px] text-muted-foreground">
                {isSmartHelper ? 'Recommended ON for conversational workflows' : 'Stream response tokens as they are generated'}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={tuning.streaming}
              aria-label="Streaming"
              onClick={() => update({ streaming: !tuning.streaming })}
              className={cn(
                'relative inline-flex h-6 w-11 items-center rounded-full transition-colors',
                tuning.streaming ? 'bg-emerald-500' : 'bg-muted',
              )}
            >
              <span className={cn(
                'inline-block h-4 w-4 transform rounded-full bg-white transition-transform',
                tuning.streaming ? 'translate-x-6' : 'translate-x-1',
              )} />
            </button>
          </div>

          {/* Retry Count */}
          <div>
            <label htmlFor={`${id}-retries`} className="text-sm font-medium">Retry Count</label>
            <Input id={`${id}-retries`} type="number" value={tuning.retryCount} onChange={(e) => update({ retryCount: parseInt(e.target.value) || 0 })} className="mt-1" min={0} max={5} />
          </div>

          {/* Budget Ceiling */}
          <div>
            <label htmlFor={`${id}-ceiling`} className="text-sm font-medium">Budget Ceiling per Call (USD)</label>
            <Input id={`${id}-ceiling`} type="number" value={tuning.budgetCeilingUsd} onChange={(e) => update({ budgetCeilingUsd: parseFloat(e.target.value) || 0 })} className="mt-1" step="0.01" min={0} />
          </div>

          {/* Logging Flag */}
          <div className="flex items-center justify-between rounded-lg border p-3">
            <div>
              <p className="text-sm font-medium">Logging / Trace</p>
              <p className="text-[11px] text-muted-foreground">Enable detailed logging for this workflow</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={tuning.loggingEnabled}
              aria-label="Logging / Trace"
              onClick={() => update({ loggingEnabled: !tuning.loggingEnabled })}
              className={cn(
                'relative inline-flex h-6 w-11 items-center rounded-full transition-colors',
                tuning.loggingEnabled ? 'bg-emerald-500' : 'bg-muted',
              )}
            >
              <span className={cn(
                'inline-block h-4 w-4 transform rounded-full bg-white transition-transform',
                tuning.loggingEnabled ? 'translate-x-6' : 'translate-x-1',
              )} />
            </button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
