import { NavLink } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/utils/cn';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

interface SidebarItemProps {
  to: string;
  icon: LucideIcon;
  label: string;
  indent?: boolean;
  badge?: number;
  collapsed?: boolean;
  onClick?: () => void;
}

export function SidebarItem({
  to,
  icon: Icon,
  label,
  indent,
  badge,
  collapsed = false,
  onClick,
}: SidebarItemProps) {
  const link = (
    <NavLink
      to={to}
      onClick={onClick}
      className={({ isActive }) =>
        cn(
          'group relative flex items-center rounded-lg text-sm font-medium transition-all duration-200',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1',
          collapsed ? 'justify-center p-2.5' : 'gap-3 px-3 py-2',
          indent && !collapsed && 'ml-6 text-xs',
          isActive
            ? 'bg-primary/10 font-bold text-primary shadow-sm'
            : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
        )
      }
      end={to === '/dashboard'}
    >
      {({ isActive }) => (
        <>
          {isActive && (
            <div className="absolute inset-y-1.5 left-0 w-1 rounded-r-full bg-primary" />
          )}
          <Icon
            className={cn(
              'h-5 w-5 shrink-0 transition-all duration-200',
              isActive
                ? 'text-primary drop-shadow-[0_0_8px_rgba(var(--primary),0.3)]'
                : 'text-muted-foreground/70 group-hover:text-foreground'
            )}
            strokeWidth={isActive ? 2.5 : 2}
            aria-hidden="true"
          />
          {!collapsed && <span className="flex-1 truncate">{label}</span>}
          {!collapsed && badge !== undefined && badge > 0 && (
            <span className="ml-auto flex h-4 min-w-[16px] items-center justify-center rounded-full bg-primary px-1 text-[9px] font-bold text-primary-foreground shadow-sm">
              {badge > 99 ? '99+' : badge}
            </span>
          )}
          {isActive && <span className="sr-only">(current page)</span>}
        </>
      )}
    </NavLink>
  );

  if (collapsed) {
    return (
      <Tooltip delayDuration={0}>
        <TooltipTrigger asChild>{link}</TooltipTrigger>
        <TooltipContent side="right" className="text-xs">
          {label}
          {badge !== undefined && badge > 0 && (
            <span className="ml-1.5 rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
              {badge}
            </span>
          )}
        </TooltipContent>
      </Tooltip>
    );
  }

  return link;
}
