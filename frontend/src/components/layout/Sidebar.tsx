import { useLocation, useNavigate } from 'react-router-dom';
import { getActiveApp } from '@/config/apps.config';
import { BRAND } from '@/config/brand.config';
import { SidebarItem } from './SidebarItem';
import { Separator } from '@/components/ui/separator';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useSidebar } from '@/providers/SidebarProvider';
import { useAuth } from '@/providers/AuthProvider';
import { cn } from '@/utils/cn';
import { PanelLeftClose, PanelLeft, LayoutGrid } from 'lucide-react';
import { SystemStatus } from './SystemStatus';

export function Sidebar() {
  const { collapsed, toggle } = useSidebar();
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const activeApp = getActiveApp(location.pathname);
  const navItems = activeApp?.navItems.filter(
    (item) => !item.allowedRoles || item.allowedRoles.includes(user?.role ?? 'viewer'),
  ) ?? [];

  return (
    <aside
      className={cn(
        'hidden flex-col border-r border-border bg-background md:flex',
        'sticky top-0 h-screen transition-all duration-300 ease-in-out',
        'dark:bg-background/80 dark:backdrop-blur-xl',
        collapsed ? 'w-16' : 'w-64'
      )}
      aria-label="Main navigation"
    >
      {/* Brand */}
      <div className={cn(
        'flex h-[52px] shrink-0 items-center border-b border-border',
        collapsed ? 'justify-center px-0' : 'gap-2 px-4'
      )}>
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary shadow-lg shadow-primary/20">
          <span className="text-xs font-bold text-primary-foreground">{BRAND.initial}</span>
        </div>
        <div
          className={cn(
            'flex items-center gap-2 transition-all duration-300',
            collapsed ? 'w-0 overflow-hidden opacity-0' : 'opacity-100'
          )}
        >
          <span className="text-sm font-bold tracking-tight text-foreground">
            {BRAND.name}
          </span>
          <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary">
            Beta
          </span>
        </div>
        {!collapsed && (
          <button
            onClick={toggle}
            className="ml-auto inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-all hover:bg-accent hover:text-accent-foreground"
            aria-label="Collapse sidebar"
          >
            <PanelLeftClose className="h-5 w-5" strokeWidth={2} />
          </button>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-2 py-3">
        {/* Expand button (collapsed state only) */}
        {collapsed && (
          <button
            onClick={toggle}
            className="mb-1 flex w-full items-center justify-center rounded-lg p-2.5 text-muted-foreground transition-all hover:bg-accent hover:text-accent-foreground"
            aria-label="Expand sidebar"
          >
            <PanelLeft className="h-5 w-5" strokeWidth={2} />
          </button>
        )}

        {/* App launcher link */}
        {collapsed ? (
          <Tooltip delayDuration={0}>
            <TooltipTrigger asChild>
              <button
                onClick={() => navigate('/apps')}
                className="mb-2 flex w-full items-center justify-center rounded-lg p-2.5 text-muted-foreground transition-all hover:bg-accent hover:text-accent-foreground"
                aria-label="App launcher"
              >
                <LayoutGrid className="h-5 w-5" strokeWidth={2} />
              </button>
            </TooltipTrigger>
            <TooltipContent side="right" className="text-xs">All Apps</TooltipContent>
          </Tooltip>
        ) : (
          <button
            onClick={() => navigate('/apps')}
            className="group mb-2 flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-all duration-200 hover:bg-accent hover:text-accent-foreground"
          >
            <LayoutGrid
              className="h-5 w-5 shrink-0 text-muted-foreground/70 transition-all duration-200 group-hover:text-foreground"
              strokeWidth={2}
            />
            <span className="flex-1 truncate text-left">All Apps</span>
          </button>
        )}

        {/* Active app nav items */}
        {activeApp && navItems.length > 0 && (
          <>
            <Separator className="my-2" />
            {!collapsed && (
              <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-widest text-muted-foreground/60">
                {activeApp.label}
              </p>
            )}
            <div className="space-y-0.5">
              {navItems.map((item) => (
                <SidebarItem
                  key={item.path}
                  to={item.path}
                  icon={item.icon}
                  label={item.label}
                  collapsed={collapsed}
                />
              ))}
            </div>
          </>
        )}
      </nav>

      {/* System Status Indicators — Admin Only */}
      {user?.role === 'admin' && <SystemStatus collapsed={collapsed} />}
    </aside>
  );
}
