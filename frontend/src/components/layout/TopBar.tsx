import { useEffect } from 'react';
import { Sun, Moon, Menu, Search, HelpCircle } from 'lucide-react';
import { useTheme } from '@/providers/ThemeProvider';
import { useMobileNav } from '@/providers/MobileNavProvider';
import { useIsMobile } from '@/hooks/useMediaQuery';
import { useLocation } from 'react-router-dom';
import { routeLabels } from '@/config/navigation.config';
import { NotificationsPopover } from './NotificationsPopover';
import { CommandPalette } from './CommandPalette';
import { TopbarBreadcrumbs } from './Breadcrumbs';
import { UserMenu } from './UserMenu';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/utils/cn';
import { useFeatureFlag } from '@/providers/FeatureFlagsProvider';

export function TopBar() {
  const { theme, setTheme } = useTheme();
  const { toggle: toggleMobileNav } = useMobileNav();
  const isMobile = useIsMobile();
  const location = useLocation();
  const isDarkModeEnabled = useFeatureFlag('dark_mode');
  const isMobileNavEnabled = useFeatureFlag('mobile_navigation');

  useEffect(() => {
    if (!isDarkModeEnabled && theme === 'dark') {
      setTheme('light');
    }
  }, [isDarkModeEnabled, theme, setTheme]);

  // Find page title for mobile
  const pageTitle = routeLabels[location.pathname] ?? '';

  return (
    <>
      <CommandPalette />
      <header
        className="sticky top-0 z-20 flex h-[52px] shrink-0 items-center gap-2 border-b border-slate-200 bg-white/80 px-4 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-950/80"
        role="banner"
        aria-label="Top bar"
      >
        {/* LEFT: Hamburger (mobile) + Breadcrumb (desktop) + Page title (mobile) */}
        <div className="flex flex-1 items-center gap-2 min-w-0">
          {/* Hamburger — md and below */}
          {isMobileNavEnabled && (
            <button
              onClick={toggleMobileNav}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 md:hidden dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
              aria-label="Toggle menu"
            >
              <Menu className="h-4 w-4" strokeWidth={1.75} />
            </button>
          )}

          {/* Breadcrumbs — md+ */}
          <div className="hidden md:block">
            <TopbarBreadcrumbs />
          </div>

          {/* Page title — mobile only */}
          {isMobile && pageTitle && (
            <h1 className="truncate text-sm font-semibold text-slate-900 dark:text-white">
              {pageTitle}
            </h1>
          )}
        </div>

        {/* CENTER: Search trigger — hidden on small mobile */}
        <button
          onClick={() => {
            document.dispatchEvent(
              new KeyboardEvent('keydown', { key: 'k', metaKey: true, ctrlKey: true })
            );
          }}
          className={cn(
            'hidden items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-500 sm:inline-flex dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800'
          )}
          aria-label="Search — press Ctrl+K"
        >
          <Search className="h-3.5 w-3.5" strokeWidth={1.75} />
          <span className="hidden lg:inline">Search…</span>
          <kbd className="hidden rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 lg:inline dark:bg-slate-700 dark:text-slate-400">
            ⌘K
          </kbd>
        </button>

        {/* RIGHT: Actions */}
        <div className="flex items-center gap-0.5">
          {/* Dark mode toggle */}
          {isDarkModeEnabled && (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                  aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                >
                  {theme === 'dark' ? (
                    <Sun className="h-4 w-4" strokeWidth={1.75} />
                  ) : (
                    <Moon className="h-4 w-4" strokeWidth={1.75} />
                  )}
                </button>
              </TooltipTrigger>
              <TooltipContent>
                {theme === 'dark' ? 'Light mode' : 'Dark mode'}
              </TooltipContent>
            </Tooltip>
          )}

          {/* Notifications popover */}
          <NotificationsPopover />

          {/* Help */}
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                aria-label="Help & support"
              >
                <HelpCircle className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </TooltipTrigger>
            <TooltipContent>Help & Support</TooltipContent>
          </Tooltip>

          {/* User menu */}
          <div className="ml-1 border-l border-slate-200 pl-2 dark:border-slate-800">
            <UserMenu />
          </div>
        </div>
      </header>
    </>
  );
}
