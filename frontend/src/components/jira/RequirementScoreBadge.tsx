import { cn } from '@/utils/cn';
import type { RequirementScoreLabel } from '@/types/jira.types';
import { getRequirementScoreLabel } from '@/utils/requirementScore';

interface RequirementScoreBadgeProps {
  score?: number | null;
  pct?: number | null;
  label?: RequirementScoreLabel;
  onClick?: () => void;
  className?: string;
}

function getVariant(score: number | null | undefined, pct: number | null | undefined, label: RequirementScoreLabel | undefined) {
  const resolvedLabel = label ?? getRequirementScoreLabel(score, pct);
  switch (resolvedLabel) {
    case 'Auto-Generate Ready':
      return {
        badge: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-400 dark:border-emerald-800',
        dot: 'bg-emerald-500',
        bar: 'bg-emerald-500',
        label: resolvedLabel,
      };
    case 'Needs Improvement':
      return {
        badge: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-400 dark:border-amber-800',
        dot: 'bg-amber-500',
        bar: 'bg-amber-500',
        label: resolvedLabel,
      };
    case 'Poor':
      return {
        badge: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-400 dark:border-red-800',
        dot: 'bg-red-500',
        bar: 'bg-red-500',
        label: resolvedLabel,
      };
    default:
      return {
        badge: 'bg-slate-50 text-slate-500 border-slate-200 dark:bg-slate-900 dark:text-slate-400 dark:border-slate-700',
        dot: 'bg-slate-400',
        bar: 'bg-slate-300',
        label: 'Unscored',
      };
  }
}

export function RequirementScoreBadge({ score, pct, label, onClick, className }: RequirementScoreBadgeProps) {
  const variant = getVariant(score, pct, label);
  const displayPct = pct ?? 0;

  const content = (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold leading-none select-none',
        variant.badge,
        onClick && 'cursor-pointer hover:opacity-80 transition-opacity',
        className,
      )}
    >
      {pct != null ? `${displayPct}%` : '—'}
    </span>
  );

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className="inline-flex">
        {content}
      </button>
    );
  }

  return content;
}

interface RequirementScoreBarProps {
  score: number;
  maxScore?: number;
  label: RequirementScoreLabel;
  pct: number;
  className?: string;
}

export function RequirementScoreBar({ score, maxScore = 9, label, pct, className }: RequirementScoreBarProps) {
  const variant = getVariant(score, pct, label);

  return (
    <div className={cn('space-y-1', className)}>
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold text-foreground">{score} / {maxScore}</span>
        <span className={cn('font-medium', variant.badge.includes('emerald') ? 'text-emerald-600' : variant.badge.includes('amber') ? 'text-amber-600' : variant.badge.includes('red') ? 'text-red-600' : 'text-slate-500')}>
          {label}
        </span>
      </div>
      <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
        <div
          className={cn('h-full rounded-full transition-all duration-500', variant.bar)}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
