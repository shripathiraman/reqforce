import { APPS } from '@/config/apps.config';
import { AppTile } from '@/components/launcher/AppTile';
import { useAuth } from '@/providers/AuthProvider';

export function AppLauncherPage() {
  const { user } = useAuth();
  const role = user?.role ?? 'viewer';

  const visibleApps = APPS.filter(
    (app) => app.allowedRoles.length === 0 || app.allowedRoles.includes(role),
  );

  const displayName = user
    ? `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim()
    : 'there';

  return (
    <div className="flex min-h-screen flex-col bg-background">
      {/* Minimal header */}
      <header className="flex h-[52px] shrink-0 items-center justify-between border-b border-border px-6">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary shadow-sm">
            <span className="text-xs font-bold text-primary-foreground">R</span>
          </div>
          <span className="text-sm font-bold tracking-tight text-foreground">ReqForge</span>
          <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary">
            Beta
          </span>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">{displayName}</span>
          <span className="rounded-full border border-border bg-muted/50 px-2.5 py-0.5 text-xs capitalize text-muted-foreground">
            {user?.role?.replace('_', ' ')}
          </span>
        </div>
      </header>

      {/* Launcher grid */}
      <main className="flex flex-1 flex-col items-center justify-center px-6 py-16">
        <div className="w-full max-w-4xl">
          <h1 className="mb-1 text-2xl font-bold text-foreground">
            Welcome back, {user?.firstName ?? 'there'}
          </h1>
          <p className="mb-10 text-muted-foreground">Select an application to get started</p>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {visibleApps.map((app) => (
              <AppTile key={app.id} app={app} userRole={role} />
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}
