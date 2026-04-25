import { cn } from '@/utils/cn';

type ProfileType = 'deterministic' | 'evaluator' | 'creative' | 'conversational';

const PROFILE_STYLES: Record<ProfileType, { bg: string; text: string; label: string }> = {
  deterministic: { bg: 'bg-emerald-500/15', text: 'text-emerald-700 dark:text-emerald-400', label: 'Deterministic' },
  evaluator: { bg: 'bg-blue-500/15', text: 'text-blue-700 dark:text-blue-400', label: 'Evaluator' },
  creative: { bg: 'bg-amber-500/15', text: 'text-amber-700 dark:text-amber-400', label: 'Creative' },
  conversational: { bg: 'bg-violet-500/15', text: 'text-violet-700 dark:text-violet-400', label: 'Conversational' },
};

const WORKFLOW_PROFILES: Record<string, ProfileType> = {
  requirementParsing: 'deterministic',
  requirementScoring: 'evaluator',
  testCaseGeneration: 'creative',
  deepevalEvaluation: 'evaluator',
  smartHelper: 'conversational',
  intentClassification: 'deterministic',
};

export function ExecutionProfileBadge({ workflowKey }: { workflowKey: string }) {
  const profile = WORKFLOW_PROFILES[workflowKey] || 'deterministic';
  const style = PROFILE_STYLES[profile];

  return (
    <span className={cn(
      'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tracking-wide uppercase',
      style.bg, style.text,
    )}>
      <span className={cn('h-1.5 w-1.5 rounded-full', style.text.replace('text-', 'bg-'))} />
      {style.label}
    </span>
  );
}
