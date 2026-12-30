import { navSections } from '@/config/navigation.config';
import { BRAND } from '@/config/brand.config';
import { SidebarItem } from './SidebarItem';
import { Separator } from '@/components/ui/separator';
import { useMobileNav } from '@/providers/MobileNavProvider';
import { useAuth } from '@/providers/AuthProvider';
import {
  Sheet,
  SheetContent,
  SheetTitle,
} from '@/components/ui/sheet';

export function MobileNav() {
  const { isOpen, close } = useMobileNav();
  const { user } = useAuth();

  return (
    <Sheet open={isOpen} onOpenChange={(open) => !open && close()}>
      <SheetContent
        side="left"
        className="flex w-[260px] flex-col p-0 sm:max-w-[260px]"
        aria-label="Navigation"
      >
        {/* Brand */}
        <div className="flex h-[52px] shrink-0 items-center gap-2 border-b border-slate-200 px-4 dark:border-slate-800">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-900 dark:bg-white">
            <span className="text-xs font-bold text-white dark:text-slate-900">{BRAND.initial}</span>
          </div>
          <SheetTitle className="text-sm font-bold tracking-tight text-slate-900 dark:text-white">
            {BRAND.name}
          </SheetTitle>
          <span className="rounded bg-amber-100 px-1 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-amber-700 dark:bg-amber-900/30 dark:text-amber-400">
            Beta
          </span>
        </div>

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto px-2 py-3" aria-label="Mobile navigation">
          {navSections
            .filter((section) => !section.adminOnly || user?.role === 'admin')
            .map((section, idx) => (
            <div key={section.id}>
              {section.adminOnly ? (
                <div className="mx-3 my-2 border-t border-slate-100 dark:border-slate-800" />
              ) : (
                idx > 0 && <Separator className="my-2" />
              )}
              <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-widest text-slate-400">
                {section.label}
              </p>
              <div className="space-y-0.5">
                {section.items.map((item) => (
                  <SidebarItem
                    key={item.path}
                    to={item.path}
                    icon={item.icon}
                    label={item.label}
                    onClick={close}
                  />
                ))}
              </div>
            </div>
          ))}
        </nav>
      </SheetContent>
    </Sheet>
  );
}
