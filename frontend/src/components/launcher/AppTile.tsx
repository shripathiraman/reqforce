import { ExternalLink } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { AppDefinition } from '@/config/apps.config';
import { getAppEntryPath, getVisibleNavItems } from '@/config/apps.config';
import type { UserRole } from '@/providers/AuthProvider';

interface AppTileProps {
  app: AppDefinition;
  userRole: UserRole;
}

export function AppTile({ app, userRole }: AppTileProps) {
  const Icon = app.icon;
  const pages = getVisibleNavItems(app, userRole).length;

  return (
    <Link
      to={getAppEntryPath(app, userRole)}
      {...(app.href && { target: '_blank', rel: 'noopener noreferrer' })}
      className="flex h-full flex-col gap-2.5 rounded-lg border border-border bg-card p-4 text-card-foreground transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
    >
      <Icon className="h-7 w-7 text-primary" strokeWidth={1.75} aria-hidden="true" />
      <span className="text-[17px] font-semibold leading-tight">{app.label}</span>
      <span className="flex-1 text-sm text-muted-foreground">{app.description}</span>
      <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
        {app.href ? (
          <>
            Opens in a new tab
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </>
        ) : (
          `${pages} ${pages === 1 ? 'page' : 'pages'}`
        )}
      </span>
    </Link>
  );
}
