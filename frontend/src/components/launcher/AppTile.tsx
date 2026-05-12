import { ExternalLink } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { cn } from '@/utils/cn';
import type { AppDefinition } from '@/config/apps.config';
import { getAppEntryPath } from '@/config/apps.config';
import type { UserRole } from '@/providers/AuthProvider';

const COLOR_STYLES: Record<string, { bg: string; icon: string }> = {
  blue:    { bg: 'bg-blue-50 dark:bg-blue-950/40',    icon: 'bg-blue-500' },
  violet:  { bg: 'bg-violet-50 dark:bg-violet-950/40', icon: 'bg-violet-500' },
  emerald: { bg: 'bg-emerald-50 dark:bg-emerald-950/40', icon: 'bg-emerald-500' },
  amber:   { bg: 'bg-amber-50 dark:bg-amber-950/40',  icon: 'bg-amber-500' },
  slate:   { bg: 'bg-slate-50 dark:bg-slate-900/60',  icon: 'bg-slate-600' },
  rose:    { bg: 'bg-rose-50 dark:bg-rose-950/40',    icon: 'bg-rose-500' },
};

interface AppTileProps {
  app: AppDefinition;
  userRole: UserRole;
}

export function AppTile({ app, userRole }: AppTileProps) {
  const navigate = useNavigate();
  const styles = COLOR_STYLES[app.color] ?? COLOR_STYLES.slate;
  const Icon = app.icon;

  function handleClick() {
    const entry = getAppEntryPath(app, userRole);
    if (app.href) {
      window.open(entry, '_blank', 'noopener,noreferrer');
    } else {
      navigate(entry);
    }
  }

  return (
    <button
      onClick={handleClick}
      className={cn(
        'group relative flex flex-col gap-4 rounded-xl border border-border bg-card p-6 text-left w-full',
        'shadow-sm transition-all duration-200',
        'hover:shadow-md hover:border-primary/30 hover:-translate-y-0.5',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2',
      )}
    >
      <div className="relative z-10 flex items-start justify-between">
        <div
          className={cn(
            'flex h-12 w-12 items-center justify-center rounded-xl shadow-sm',
            styles.icon,
          )}
        >
          <Icon className="h-6 w-6 text-white" strokeWidth={2} />
        </div>
        {app.href && (
          <ExternalLink className="h-3.5 w-3.5 text-muted-foreground/40 transition-colors group-hover:text-muted-foreground" />
        )}
      </div>

      <div className="relative z-10">
        <p className="font-semibold text-foreground">{app.label}</p>
        <p className="mt-1 text-sm text-muted-foreground leading-snug">{app.description}</p>
      </div>

      {/* Subtle colour wash on hover */}
      <div
        className={cn(
          'absolute inset-0 rounded-xl opacity-0 transition-opacity duration-200 group-hover:opacity-100',
          styles.bg,
          'pointer-events-none',
        )}
      />
    </button>
  );
}
