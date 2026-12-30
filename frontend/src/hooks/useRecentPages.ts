import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { APPS, getVisibleNavItems } from '@/config/apps.config';
import { useAuth } from '@/providers/AuthProvider';

const MAX_RECENT = 3;

const storageKey = (userId: string) => `recent-pages:${userId}`;

function readPaths(userId: string): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey(userId)) ?? '[]');
    return Array.isArray(saved) ? saved.filter((path) => typeof path === 'string') : [];
  } catch {
    return [];
  }
}

/** Remembers the current page in this browser, if it is one of the pages in a module's menu. */
export function useRecordRecentPage() {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const userId = user?.id;

  useEffect(() => {
    const isModulePage = APPS.some((app) => app.navItems.some((item) => item.path === pathname));
    if (!userId || !isModulePage) return;
    const others = readPaths(userId).filter((path) => path !== pathname);
    localStorage.setItem(
      storageKey(userId),
      JSON.stringify([pathname, ...others].slice(0, MAX_RECENT)),
    );
  }, [pathname, userId]);
}

/** The pages this person opened last, newest first, without those their role may not open. */
export function useRecentPages(): { path: string; label: string }[] {
  const { user } = useAuth();
  if (!user) return [];

  const pages = APPS.filter(
    (app) => app.allowedRoles.length === 0 || app.allowedRoles.includes(user.role),
  ).flatMap((app) =>
    getVisibleNavItems(app, user.role).map(({ path, label }) => ({
      path,
      label: `${app.label} / ${label}`,
    })),
  );
  return readPaths(user.id).flatMap((path) => pages.find((page) => page.path === path) ?? []);
}
