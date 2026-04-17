import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Ticket,
  FlaskConical,
  MessageSquareMore,
  MoreHorizontal,
} from 'lucide-react';
import { useMobileNav } from '@/providers/MobileNavProvider';
import { cn } from '@/utils/cn';

const BOTTOM_ITEMS = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/jira-tickets', label: 'Jira', icon: Ticket },
  { href: '/test-cases', label: 'Tests', icon: FlaskConical },
  { href: '/chatbot', label: 'AI Chat', icon: MessageSquareMore },
];

export function BottomNav() {
  const { open: openMore } = useMobileNav();

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-50 flex h-14 items-center border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950 md:hidden"
      aria-label="Mobile navigation"
    >
      {BOTTOM_ITEMS.map((item) => (
        <NavLink
          key={item.href}
          to={item.href}
          className={({ isActive }) =>
            cn(
              'relative flex flex-1 flex-col items-center justify-center gap-0.5 py-2',
              'text-slate-400 dark:text-slate-500',
              isActive && 'text-slate-900 dark:text-white'
            )
          }
        >
          {({ isActive }) => (
            <>
              {isActive && (
                <span className="absolute top-0 h-0.5 w-8 rounded-full bg-slate-900 dark:bg-white" />
              )}
              <item.icon
                size={18}
                strokeWidth={isActive ? 2 : 1.75}
                aria-hidden="true"
              />
              <span className="text-[10px] font-medium">{item.label}</span>
            </>
          )}
        </NavLink>
      ))}

      {/* More button — opens the sheet with remaining items */}
      <button
        onClick={openMore}
        className="relative flex flex-1 flex-col items-center justify-center gap-0.5 py-2 text-slate-400 dark:text-slate-500"
        aria-label="More navigation options"
      >
        <MoreHorizontal size={18} strokeWidth={1.75} aria-hidden="true" />
        <span className="text-[10px] font-medium">More</span>
      </button>
    </nav>
  );
}
