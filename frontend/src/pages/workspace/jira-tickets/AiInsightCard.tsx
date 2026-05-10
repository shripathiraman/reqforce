import { Sparkles, ArrowRight, CheckCircle2, AlertCircle, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/utils/cn';

interface AiInsightCardProps {
  insight: {
    icon: any;
    title: string;
    cta?: string;
    onClick?: () => void;
  } | null;
  onDismiss?: () => void;
  className?: string;
}

export function AiInsightCard({ insight, onDismiss, className }: AiInsightCardProps) {
  if (!insight) {
    return (
      <div className={cn(
        "relative overflow-hidden rounded-xl border border-border bg-card p-4 transition-all hover:shadow-md",
        className
      )}>
        <div className="absolute -right-2 -top-2 h-16 w-16 opacity-[0.03]">
          <Sparkles className="h-full w-full" />
        </div>
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <div>
            <h4 className="text-sm font-semibold text-foreground">Project Healthy</h4>
            <p className="text-xs text-muted-foreground line-clamp-1">All tickets are up to date and categorized.</p>
          </div>
        </div>
      </div>
    );
  }

  const Icon = insight.icon || Sparkles;

  return (
    <div className={cn(
      "group relative overflow-hidden rounded-xl border border-amber-200 bg-amber-50/50 p-4 transition-all hover:shadow-md hover:bg-amber-50 dark:border-amber-900 dark:bg-amber-950/20 dark:hover:bg-amber-950/30",
      className
    )}>
      {/* Decorative background icon */}
      <div className="absolute -right-2 -top-2 h-16 w-16 text-amber-500/10 transition-transform group-hover:scale-110">
        <Icon className="h-full w-full" />
      </div>

      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-600 shadow-sm transition-colors group-hover:bg-amber-200 dark:bg-amber-900 dark:text-amber-400">
            <Icon className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <h4 className="text-sm font-semibold text-amber-900 dark:text-amber-200">AI Assistant Suggestion</h4>
            <p className="pr-6 text-xs text-amber-800 dark:text-amber-300 leading-relaxed">{insight.title}</p>
          </div>
        </div>
        
        {onDismiss && (
          <button
            onClick={onDismiss}
            className="rounded-full p-1 text-amber-400 hover:bg-amber-200/50 hover:text-amber-600 transition-colors"
            title="Dismiss"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {insight.cta && (
        <div className="mt-4 flex animate-in fade-in slide-in-from-top-1 duration-500">
          <Button 
            size="sm" 
            onClick={insight.onClick}
            className="h-8 bg-amber-600 text-white hover:bg-amber-700 shadow-sm"
          >
            {insight.cta}
            <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
          </Button>
        </div>
      )}
    </div>
  );
}
