import { Badge } from '../ui/badge';
import { cn } from '@/utils/cn';

type Priority = 'critical' | 'highest' | 'high' | 'medium' | 'low' | 'lowest' | 'none' | string;

const priorityConfig: Record<string, { label: string; class: string }> = {
  critical: { label: 'Critical', class: 'bg-red-600/10 text-red-700 hover:bg-red-600/20' },
  highest: { label: 'Highest', class: 'bg-red-500/10 text-red-600 hover:bg-red-500/20' },
  high: { label: 'High', class: 'bg-red-500/10 text-red-600 hover:bg-red-500/20' },
  medium: { label: 'Medium', class: 'bg-amber-500/10 text-amber-800 dark:text-amber-400 hover:bg-amber-500/20' },
  low: { label: 'Low', class: 'bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500/20' },
  lowest: { label: 'Lowest', class: 'bg-slate-500/10 text-slate-500 hover:bg-slate-500/20' },
  none: { label: 'None', class: 'bg-slate-500/10 text-slate-500 hover:bg-slate-500/20' },
};

interface PriorityBadgeProps {
  priority: Priority;
  className?: string;
}

export function PriorityBadge({ priority, className }: PriorityBadgeProps) {
  const key = priority?.toLowerCase() ?? 'none';
  const config = priorityConfig[key] ?? { label: priority, class: 'bg-muted text-muted-foreground' };
  return (
    <Badge variant="secondary" className={cn('font-medium shadow-none', config.class, className)}>
      {config.label}
    </Badge>
  );
}
