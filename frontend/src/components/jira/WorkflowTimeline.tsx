import { cn } from '../../utils/cn';
import type { JiraTicket, JiraTicketStatus } from '../../types/jira.types';

interface Step {
  key: string;
  label: string;
  statuses: JiraTicketStatus[];
  terminalStatuses?: JiraTicketStatus[];
}

const WORKFLOW_STEPS: Step[] = [
  { key: 'ready', label: 'Ready for Parsing', statuses: ['ready_for_parsing'] },
  { key: 'parsing', label: 'Parsing', statuses: ['parsing'] },
  { key: 'scoring', label: 'Scoring', statuses: ['scoring'] },
  {
    key: 'review',
    label: 'Review',
    statuses: ['review_required'],
    terminalStatuses: ['rejected'],
  },
  {
    key: 'queued',
    label: 'Generation Queued',
    statuses: ['generation_queued'],
  },
  { key: 'generating', label: 'Generating', statuses: ['generating'] },
  {
    key: 'generated',
    label: 'Generated',
    statuses: ['generated', 'completed'],
  },
];

type StepState = 'completed' | 'active' | 'failed' | 'pending';

function getStepState(step: Step, currentStatus: JiraTicketStatus): StepState {
  if (step.statuses.includes(currentStatus)) return 'active';
  if (step.terminalStatuses?.includes(currentStatus)) return 'failed';

  const allStatuses = WORKFLOW_STEPS.flatMap(s => s.statuses);
  const currentIndex = allStatuses.findIndex(s => s === currentStatus);
  const stepMaxIndex = Math.max(...step.statuses.map(s => allStatuses.indexOf(s)));

  if (currentStatus === 'needs_fix' || currentStatus === 'cancelled') {
    // Mark everything up to the failure point as completed
    return stepMaxIndex < currentIndex || stepMaxIndex === -1 ? 'completed' : 'pending';
  }

  if (currentIndex > stepMaxIndex && stepMaxIndex !== -1) return 'completed';
  return 'pending';
}

interface WorkflowTimelineProps {
  ticket: JiraTicket;
}

export function WorkflowTimeline({ ticket }: WorkflowTimelineProps) {
  const { status } = ticket;
  const isTerminal = ['rejected', 'cancelled', 'needs_fix'].includes(status);

  return (
    <div className="space-y-0">
      {WORKFLOW_STEPS.map((step, i) => {
        const state = getStepState(step, status);
        const isLast = i === WORKFLOW_STEPS.length - 1;

        return (
          <div key={step.key} className="flex gap-3">
            {/* Connector column */}
            <div className="flex flex-col items-center">
              <div
                className={cn(
                  'h-5 w-5 rounded-full border-2 flex items-center justify-center shrink-0 mt-0.5',
                  state === 'completed' && 'border-green-500 bg-green-500',
                  state === 'active' && 'border-blue-500 bg-blue-100 dark:bg-blue-900/40',
                  state === 'failed' && 'border-red-500 bg-red-100 dark:bg-red-900/40',
                  state === 'pending' && 'border-muted-foreground/30 bg-background',
                )}
              >
                {state === 'completed' && (
                  <svg className="h-3 w-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                  </svg>
                )}
                {state === 'active' && (
                  <span className="h-2 w-2 rounded-full bg-blue-500 animate-pulse" />
                )}
                {state === 'failed' && (
                  <span className="h-2 w-2 rounded-full bg-red-500" />
                )}
              </div>
              {!isLast && (
                <div
                  className={cn(
                    'w-0.5 grow my-0.5',
                    state === 'completed' ? 'bg-green-500' : 'bg-muted-foreground/20',
                  )}
                />
              )}
            </div>

            {/* Content */}
            <div className="pb-4 flex-1 min-w-0">
              <p
                className={cn(
                  'text-sm font-medium',
                  state === 'completed' && 'text-green-700 dark:text-green-400',
                  state === 'active' && 'text-blue-700 dark:text-blue-400',
                  state === 'failed' && 'text-red-600 dark:text-red-400',
                  state === 'pending' && 'text-muted-foreground',
                )}
              >
                {step.label}
              </p>
              {state === 'active' && ticket.lastError && (
                <p className="mt-0.5 text-xs text-red-500 truncate">{ticket.lastError}</p>
              )}
            </div>
          </div>
        );
      })}

      {/* Terminal states */}
      {isTerminal && (
        <div className="flex gap-3">
          <div className="flex flex-col items-center">
            <div className="h-5 w-5 rounded-full border-2 border-red-500 bg-red-100 dark:bg-red-900/40 flex items-center justify-center shrink-0 mt-0.5">
              <span className="h-2 w-2 rounded-full bg-red-500" />
            </div>
          </div>
          <div className="pb-4 flex-1">
            <p className="text-sm font-medium text-red-600 dark:text-red-400 capitalize">
              {status.replace(/_/g, ' ')}
            </p>
            {ticket.lastError && (
              <p className="mt-0.5 text-xs text-muted-foreground">{ticket.lastError}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
