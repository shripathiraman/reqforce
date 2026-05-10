import { cn } from '@/utils/cn';
import { useWorkflowState } from '@/hooks/useWorkflow';
import { Badge } from '@/components/ui/badge';
import { Loader2, CheckCircle2, XCircle, Clock, AlertCircle } from 'lucide-react';
import type { WorkflowNode, WorkflowStatus } from '@/types/workflow.types';

const NODES: { key: WorkflowNode; label: string }[] = [
  { key: 'extract', label: 'Extract' },
  { key: 'parse', label: 'Parse' },
  { key: 'score', label: 'Score' },
  { key: 'hitl_review', label: 'HITL Review' },
  { key: 'generate', label: 'Generate' },
  { key: 'evaluate', label: 'Evaluate' },
  { key: 'export', label: 'Export' },
];

function nodeState(
  nodeKey: WorkflowNode,
  currentNode: WorkflowNode,
  previousNodes: string[],
  status: WorkflowStatus,
): 'done' | 'active' | 'pending' | 'error' | 'skipped' {
  if (previousNodes.includes(nodeKey)) return 'done';
  if (currentNode === nodeKey) {
    if (status === 'failed') return 'error';
    if (status === 'waiting_hitl' && nodeKey === 'hitl_review') return 'active';
    return 'active';
  }
  return 'pending';
}

interface Props {
  workflowStateId: string;
  className?: string;
}

export function WorkflowStatusPanel({ workflowStateId, className }: Props) {
  const { data, isLoading, isError } = useWorkflowState(workflowStateId);

  if (isLoading) {
    return (
      <div className={cn('flex items-center gap-2 text-sm text-muted-foreground', className)}>
        <Loader2 className="h-4 w-4 animate-spin" />
        Loading workflow…
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className={cn('flex items-center gap-2 text-sm text-destructive', className)}>
        <AlertCircle className="h-4 w-4" />
        Failed to load workflow state
      </div>
    );
  }

  const statusBadgeVariant: Record<WorkflowStatus, 'default' | 'secondary' | 'destructive' | 'outline'> = {
    running: 'default',
    waiting_hitl: 'secondary',
    completed: 'outline',
    failed: 'destructive',
  };

  const statusLabel: Record<WorkflowStatus, string> = {
    running: 'Running',
    waiting_hitl: 'Awaiting Review',
    completed: 'Completed',
    failed: 'Failed',
  };

  return (
    <div className={cn('space-y-4', className)}>
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium text-muted-foreground uppercase tracking-widest">
          Workflow Status
        </p>
        <Badge variant={statusBadgeVariant[data.status]}>
          {data.status === 'running' && <Loader2 className="mr-1 h-3 w-3 animate-spin" />}
          {statusLabel[data.status]}
        </Badge>
      </div>

      {/* Node timeline */}
      <ol className="relative border-l border-border ml-2 space-y-3">
        {NODES.map(({ key, label }) => {
          const state = nodeState(key, data.currentNode, data.previousNodes, data.status);

          const iconMap = {
            done: <CheckCircle2 className="h-4 w-4 text-emerald-500" />,
            active:
              data.status === 'waiting_hitl' && key === 'hitl_review' ? (
                <Clock className="h-4 w-4 text-amber-500" />
              ) : (
                <Loader2 className="h-4 w-4 animate-spin text-primary" />
              ),
            error: <XCircle className="h-4 w-4 text-destructive" />,
            pending: <div className="h-3 w-3 rounded-full border border-muted-foreground/40 bg-background" />,
            skipped: <div className="h-3 w-3 rounded-full border border-muted-foreground/20 bg-muted" />,
          };

          return (
            <li key={key} className="ml-4">
              <span className="absolute -left-2 flex h-4 w-4 items-center justify-center">
                {iconMap[state]}
              </span>
              <p
                className={cn(
                  'text-sm',
                  state === 'done' && 'text-foreground',
                  state === 'active' && 'font-medium text-primary',
                  state === 'pending' && 'text-muted-foreground',
                  state === 'error' && 'text-destructive',
                )}
              >
                {label}
              </p>
            </li>
          );
        })}
      </ol>

      {data.lastError && (
        <div className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2">
          <p className="text-xs text-destructive">{data.lastError}</p>
        </div>
      )}
    </div>
  );
}
