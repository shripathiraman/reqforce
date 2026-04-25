import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Shield, DollarSign, RotateCcw, Clock } from 'lucide-react';
import type { WorkflowTuning } from '@/hooks/useSettings';
import type { WorkflowKey } from './WorkflowConfigTable';
import { WORKFLOW_META } from './WorkflowConfigTable';

interface GuardrailSidebarProps {
  workflows: Record<WorkflowKey, WorkflowTuning>;
}

function estimateCostPosture(workflows: Record<WorkflowKey, WorkflowTuning>): { level: string; color: string } {
  const totalCeiling = Object.values(workflows).reduce((sum, w) => sum + (w.budgetCeilingUsd || 0), 0);
  if (totalCeiling <= 0.2) return { level: 'Low', color: 'text-emerald-600 dark:text-emerald-400' };
  if (totalCeiling <= 0.5) return { level: 'Moderate', color: 'text-amber-600 dark:text-amber-400' };
  return { level: 'High', color: 'text-red-600 dark:text-red-400' };
}

export function GuardrailSidebar({ workflows }: GuardrailSidebarProps) {
  const costPosture = estimateCostPosture(workflows);
  const totalRetries = Object.values(workflows).reduce((sum, w) => sum + (w.retryCount || 0), 0);
  const schemaWorkflows = Object.entries(workflows).filter(([, w]) => w.responseMode === 'schema' || w.responseMode === 'json');
  const streamingWorkflows = Object.entries(workflows).filter(([, w]) => w.streaming);

  return (
    <Card className="p-5 space-y-5 shadow-sm border-border/50">
      <div>
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <Shield className="h-4 w-4 text-muted-foreground" />
          Policy Overview
        </h3>
        <p className="text-[11px] text-muted-foreground mt-0.5">Guardrails and routing summary</p>
      </div>

      <Separator />

      {/* Credential Scope */}
      <div>
        <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Credential Scope</p>
        <p className="text-sm mt-1">Workspace-level integrations</p>
        <p className="text-[11px] text-muted-foreground">API keys managed via environment variables and profile settings</p>
      </div>

      <Separator />

      {/* Cost Posture */}
      <div>
        <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Estimated Cost Posture</p>
        <div className="flex items-center gap-2 mt-1.5">
          <DollarSign className="h-4 w-4 text-muted-foreground" />
          <span className={`text-sm font-semibold ${costPosture.color}`}>{costPosture.level}</span>
        </div>
        <p className="text-[11px] text-muted-foreground mt-0.5">
          Combined budget ceiling: ${Object.values(workflows).reduce((s, w) => s + (w.budgetCeilingUsd || 0), 0).toFixed(2)} / call cycle
        </p>
      </div>

      <Separator />

      {/* Guardrails */}
      <div>
        <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Guardrails</p>
        <ul className="mt-2 space-y-2 text-sm">
          <li className="flex items-start gap-2">
            <RotateCcw className="h-3.5 w-3.5 mt-0.5 text-muted-foreground shrink-0" />
            <span><strong>{totalRetries}</strong> total retries across {Object.keys(workflows).length} workflows</span>
          </li>
          <li className="flex items-start gap-2">
            <Shield className="h-3.5 w-3.5 mt-0.5 text-muted-foreground shrink-0" />
            <span><strong>{schemaWorkflows.length}</strong> workflows enforce JSON/Schema mode</span>
          </li>
          <li className="flex items-start gap-2">
            <Clock className="h-3.5 w-3.5 mt-0.5 text-muted-foreground shrink-0" />
            <span><strong>{streamingWorkflows.length}</strong> workflow(s) with streaming enabled</span>
          </li>
        </ul>
      </div>

      <Separator />

      {/* Execution Profile Legend */}
      <div>
        <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Execution Profiles</p>
        <ul className="mt-2 space-y-1.5">
          <li className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            <span className="text-xs"><strong>Deterministic</strong> — Low temp, schema output</span>
          </li>
          <li className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-blue-500" />
            <span className="text-xs"><strong>Evaluator</strong> — Strict reasoning, low variance</span>
          </li>
          <li className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-amber-500" />
            <span className="text-xs"><strong>Creative</strong> — Moderate temp, controlled output</span>
          </li>
          <li className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-violet-500" />
            <span className="text-xs"><strong>Conversational</strong> — Higher temp, streaming</span>
          </li>
        </ul>
      </div>
    </Card>
  );
}
