import type { WorkflowTuning } from '@/hooks/useSettings';
import { WorkflowConfigRow } from './WorkflowConfigRow';
import { WORKFLOW_DEFAULTS, WORKFLOW_KEYS, type WorkflowKey } from './workflows';

// ─── WorkflowConfigTable Component ──────────────────────────

interface WorkflowConfigTableProps {
  workflows: Record<WorkflowKey, WorkflowTuning>;
  globalPrimary: { provider: string; simpleModel: string; largeModel: string };
  globalFallback: { provider: string; simpleModel: string; largeModel: string };
  onWorkflowChange: (key: WorkflowKey, tuning: WorkflowTuning) => void;
}

export function WorkflowConfigTable({ workflows, globalPrimary, globalFallback, onWorkflowChange }: WorkflowConfigTableProps) {
  return (
    <div className="space-y-3">
      {/* Column headers (desktop) */}
      <div className="hidden lg:grid lg:grid-cols-[minmax(220px,1.3fr)_120px_1fr_auto] gap-4 px-4 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        <span>Workflow</span>
        <span className="text-center">Status</span>
        <span>Routing</span>
        <span>Actions</span>
      </div>

      {WORKFLOW_KEYS.map((key) => (
        <WorkflowConfigRow
          key={key}
          workflowKey={key}
          tuning={workflows[key] || WORKFLOW_DEFAULTS[key]}
          globalPrimary={globalPrimary}
          globalFallback={globalFallback}
          onTuningChange={(t) => onWorkflowChange(key, t)}
        />
      ))}
    </div>
  );
}
