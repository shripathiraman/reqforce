import { Badge } from '../ui/badge';
import { cn } from '../../utils/cn';

interface StatusBadgeProps {
  status: string;
  className?: string;
  variant?: 'outline' | 'solid';
}

export function StatusBadge({ status, className, variant = 'solid' }: StatusBadgeProps) {
  const normalizedStatus = status.toLowerCase();
  
  const statusConfig: Record<string, { label: string; class: string; outlineClass: string }> = {
    'pending_review': { label: 'Pending Review', class: 'bg-amber-500/10 text-amber-800 dark:text-amber-400 hover:bg-amber-500/20', outlineClass: 'text-amber-500 border-amber-500/50' },
    'approved': { label: 'Approved', class: 'bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500/20', outlineClass: 'text-emerald-500 border-emerald-500/50' },
    'rejected': { label: 'Rejected', class: 'bg-red-500/10 text-red-600 hover:bg-red-500/20', outlineClass: 'text-red-500 border-red-500/50' },
    'archived': { label: 'Archived', class: 'bg-slate-500/10 text-slate-600 hover:bg-slate-500/20 dark:text-slate-400', outlineClass: 'text-slate-500 border-slate-500/50' },
    'new': { label: 'New', class: 'bg-sky-500/10 text-sky-600 hover:bg-sky-500/20', outlineClass: 'text-sky-500 border-sky-500/50' },
    'updated': { label: 'Updated', class: 'bg-blue-500/10 text-blue-600 hover:bg-blue-500/20', outlineClass: 'text-blue-500 border-blue-500/50' },
    'ready_for_parsing': { label: 'Ready for Parsing', class: 'bg-cyan-500/10 text-cyan-600 hover:bg-cyan-500/20', outlineClass: 'text-cyan-500 border-cyan-500/50' },
    'parsing': { label: 'Parsing', class: 'bg-violet-500/10 text-violet-600 hover:bg-violet-500/20', outlineClass: 'text-violet-500 border-violet-500/50' },
    'scoring': { label: 'Scoring', class: 'bg-orange-500/10 text-orange-600 hover:bg-orange-500/20', outlineClass: 'text-orange-500 border-orange-500/50' },
    'review_required': { label: 'Review Required', class: 'bg-amber-500/10 text-amber-800 dark:text-amber-400 hover:bg-amber-500/20', outlineClass: 'text-amber-500 border-amber-500/50' },
    'ready_for_generation': { label: 'Ready', class: 'bg-lime-500/10 text-lime-600 hover:bg-lime-500/20', outlineClass: 'text-lime-500 border-lime-500/50' },
    'generation_queued': { label: 'Gen Queued', class: 'bg-indigo-500/10 text-indigo-600 hover:bg-indigo-500/20', outlineClass: 'text-indigo-500 border-indigo-500/50' },
    'generating': { label: 'Generating', class: 'bg-purple-500/10 text-purple-600 hover:bg-purple-500/20', outlineClass: 'text-purple-500 border-purple-500/50' },
    'generated': { label: 'Generated', class: 'bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500/20', outlineClass: 'text-emerald-500 border-emerald-500/50' },
    'completed': { label: 'Completed', class: 'bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500/20', outlineClass: 'text-emerald-500 border-emerald-500/50' },
    'needs_fix': { label: 'Needs Fix', class: 'bg-rose-500/10 text-rose-600 hover:bg-rose-500/20', outlineClass: 'text-rose-500 border-rose-500/50' },
    'reprocessing_required': { label: 'Reprocessing', class: 'bg-amber-500/10 text-amber-800 dark:text-amber-400 hover:bg-amber-500/20', outlineClass: 'text-amber-500 border-amber-500/50' },
    'failed': { label: 'Failed', class: 'bg-destructive/10 text-destructive hover:bg-destructive/20', outlineClass: 'text-destructive border-destructive/50' },
    'queued': { label: 'Queued', class: 'bg-indigo-500/10 text-indigo-600 hover:bg-indigo-500/20', outlineClass: 'text-indigo-500 border-indigo-500/50' },
    'processing': { label: 'Processing', class: 'bg-blue-500/10 text-blue-600 hover:bg-blue-500/20', outlineClass: 'text-blue-500 border-blue-500/50' },
    'skipped': { label: 'Skipped', class: 'bg-slate-500/10 text-slate-600 hover:bg-slate-500/20', outlineClass: 'text-slate-500 border-slate-500/50' },
    'cancelled': { label: 'Cancelled', class: 'bg-slate-500/10 text-slate-600 hover:bg-slate-500/20', outlineClass: 'text-slate-500 border-slate-500/50' },
  };

  const config = statusConfig[normalizedStatus] || {
    label: status.replaceAll('_', ' '),
    class: 'bg-muted text-muted-foreground',
    outlineClass: 'border-muted text-muted-foreground'
  };

  if (variant === 'outline') {
    return (
      <Badge variant="outline" className={cn("capitalize font-medium shadow-none", config.outlineClass, className)}>
        {config.label}
      </Badge>
    );
  }

  return (
    <Badge variant="secondary" className={cn("capitalize font-medium shadow-none", config.class, className)}>
      {config.label}
    </Badge>
  );
}
