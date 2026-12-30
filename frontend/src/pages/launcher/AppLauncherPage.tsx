import { Link } from 'react-router-dom';
import { APPS } from '@/config/apps.config';
import { AppTile } from '@/components/launcher/AppTile';
import { BrandMark } from '@/components/shared/BrandMark';
import { UserMenu } from '@/components/layout/UserMenu';
import { useRecentPages } from '@/hooks/useRecentPages';
import { useAuth } from '@/providers/AuthProvider';
import { useBranding } from '@/providers/BrandingProvider';

export function AppLauncherPage() {
  const { appName, tagline } = useBranding();
  const { user } = useAuth();
  const recentPages = useRecentPages();
  const role = user?.role ?? 'viewer';

  const visibleApps = APPS.filter(
    (app) => app.allowedRoles.length === 0 || app.allowedRoles.includes(role),
  );
  const today = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="flex min-h-14 shrink-0 items-center justify-between gap-4 border-b border-border bg-card px-4 py-2 md:px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <BrandMark />
          <div className="min-w-0 leading-tight">
            <p className="font-semibold text-foreground">{appName}</p>
            <p className="text-xs text-muted-foreground">{tagline}</p>
          </div>
        </div>
        <UserMenu />
      </header>

      <main className="mx-auto flex w-full max-w-[1680px] flex-1 flex-col gap-6 px-4 py-6 md:gap-10 md:px-10 md:py-10">
        <div>
          <p className="text-sm text-muted-foreground">{today}</p>
          <h1 className="mt-1 text-balance text-[26px] font-semibold leading-[1.1] tracking-tight text-foreground md:text-[38px]">
            Where are you working today?
          </h1>
        </div>

        <ul
          aria-label="Modules"
          className="grid grid-cols-1 gap-4 md:grid-cols-3 md:gap-6 min-[1200px]:grid-cols-4 min-[1200px]:gap-7 min-[1600px]:grid-cols-5"
        >
          {visibleApps.map((app) => (
            <li key={app.id}>
              <AppTile app={app} userRole={role} />
            </li>
          ))}
        </ul>

        {recentPages.length > 0 && (
          <div>
            <h2 id="recent-pages" className="text-sm text-muted-foreground">
              Pick up where you left off
            </h2>
            <ul aria-labelledby="recent-pages" className="mt-1">
              {recentPages.map(({ path, label }) => (
                <li key={path}>
                  <Link
                    to={path}
                    className="inline-block rounded-sm py-1.5 text-[15px] text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </main>
    </div>
  );
}
