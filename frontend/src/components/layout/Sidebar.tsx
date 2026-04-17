import { navSections } from '@/config/navigation.config';
import { SidebarItem } from './SidebarItem';
import { Separator } from '@/components/ui/separator';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useSidebar } from '@/providers/SidebarProvider';
import { useAuth } from '@/providers/AuthProvider';
import { cn } from '@/utils/cn';
import { PanelLeftClose, PanelLeft, LogOut } from 'lucide-react';

export function Sidebar() {
  const { collapsed, toggle } = useSidebar();
  const { user, logout } = useAuth();

  const initials =
    (user?.firstName?.charAt(0) ?? '') + (user?.lastName?.charAt(0) ?? '') || 'U';
  const displayName = user
    ? `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim()
    : 'User';
  const displayRole = user?.role?.replace('_', ' ') ?? '';

  return (
    <aside
      className={cn(
        'hidden flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950 md:flex',
        'sticky top-0 h-screen transition-all duration-200 ease-in-out',
        collapsed ? 'w-16' : 'w-60'
      )}
      aria-label="Main navigation"
    >
      {/* Brand */}
      <div className="flex h-[52px] shrink-0 items-center gap-2 border-b border-slate-200 px-3 dark:border-slate-800">
        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-900 dark:bg-white">
          <span className="text-xs font-bold text-white dark:text-slate-900">R</span>
        </div>
        <div
          className={cn(
            'flex items-center gap-2 transition-all duration-200',
            collapsed ? 'w-0 overflow-hidden opacity-0' : 'opacity-100'
          )}
        >
          <span className="text-sm font-bold tracking-tight text-slate-900 dark:text-white">
            ReqForge
          </span>
          <span className="rounded bg-amber-100 px-1 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-amber-700 dark:bg-amber-900/30 dark:text-amber-400">
            Beta
          </span>
        </div>
        <button
          onClick={toggle}
          className={cn(
            'ml-auto inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-300',
            collapsed && 'ml-0'
          )}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? (
            <PanelLeft className="h-4 w-4" />
          ) : (
            <PanelLeftClose className="h-4 w-4" />
          )}
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-2 py-3">
        {navSections
          .filter((section) => !section.adminOnly || user?.role === 'admin')
          .map((section, idx) => (
          <div key={section.id}>
            {section.adminOnly ? (
              <div className="mx-3 my-2 border-t border-slate-100 dark:border-slate-800" />
            ) : (
              idx > 0 && <Separator className="my-2" />
            )}
            {!collapsed && (
              <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-widest text-slate-400">
                {section.label}
              </p>
            )}
            <div className="space-y-0.5">
              {section.items.map((item) => (
                <SidebarItem
                  key={item.path}
                  to={item.path}
                  icon={item.icon}
                  label={item.label}
                  badge={item.badge}
                  collapsed={collapsed}
                />
              ))}
            </div>
          </div>
        ))}
      </nav>

      {/* User Profile — pinned bottom */}
      <div className="shrink-0 border-t border-slate-200 p-2 dark:border-slate-800">
        {collapsed ? (
          <Tooltip delayDuration={0}>
            <TooltipTrigger asChild>
              <button
                onClick={logout}
                className="flex w-full items-center justify-center rounded-md p-2 transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label={`${displayName} — ${displayRole}. Click to logout.`}
              >
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900 dark:bg-white">
                  <span className="text-[10px] font-semibold text-white dark:text-slate-900">
                    {initials}
                  </span>
                </div>
              </button>
            </TooltipTrigger>
            <TooltipContent side="right">
              <p className="font-medium">{displayName}</p>
              <p className="text-[10px] capitalize text-muted-foreground">{displayRole}</p>
            </TooltipContent>
          </Tooltip>
        ) : (
          <div className="flex items-center gap-2.5 rounded-md px-2 py-1.5">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-900 dark:bg-white">
              <span className="text-[10px] font-semibold text-white dark:text-slate-900">
                {initials}
              </span>
            </div>
            <div className="flex-1 overflow-hidden">
              <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                {displayName}
              </p>
              <p className="truncate text-[10px] capitalize text-slate-500">{displayRole}</p>
            </div>
            <button
              onClick={logout}
              className="shrink-0 rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-red-500 dark:hover:bg-slate-800"
              aria-label="Logout"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
