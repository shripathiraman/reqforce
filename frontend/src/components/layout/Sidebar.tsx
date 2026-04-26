import { navSections } from '@/config/navigation.config';
import { SidebarItem } from './SidebarItem';
import { Separator } from '@/components/ui/separator';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useSidebar } from '@/providers/SidebarProvider';
import { useAuth } from '@/providers/AuthProvider';
import { cn } from '@/utils/cn';
import { PanelLeftClose, PanelLeft, LogOut } from 'lucide-react';
import { SystemStatus } from './SystemStatus';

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
          <span className="text-xs font-bold text-primary-foreground">R</span>
        </div>
        <div
          className={cn(
            'flex items-center gap-2 transition-all duration-300',
            collapsed ? 'w-0 overflow-hidden opacity-0' : 'opacity-100'
          )}
        >
          <span className="text-sm font-bold tracking-tight text-foreground">
            ReqForge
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
        {collapsed && (
          <button
            onClick={toggle}
            className="mb-1 flex w-full items-center justify-center rounded-lg p-2.5 text-muted-foreground transition-all hover:bg-accent hover:text-accent-foreground"
            aria-label="Expand sidebar"
          >
            <PanelLeft className="h-5 w-5" strokeWidth={2} />
          </button>
        )}
        {navSections
          .filter((section) => !section.adminOnly || user?.role === 'admin')
          .map((section, idx) => (
          <div key={section.id}>
            {section.adminOnly ? (
              <div className="mx-3 my-2 border-t border-border" />
            ) : (
              idx > 0 && <Separator className="my-2" />
            )}
            {!collapsed && (
              <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-widest text-muted-foreground/60">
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

      {/* System Status Indicators — Admin Only */}
      {user?.role === 'admin' && <SystemStatus collapsed={collapsed} />}
    </aside>
  );
}
