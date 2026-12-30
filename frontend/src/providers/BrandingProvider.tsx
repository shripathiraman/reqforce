import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { DEFAULT_BRANDING } from '@/config/brand.config';
import type { Branding } from '@/config/brand.config';
import { useBrandingSettings } from '@/hooks/useBrandingSettings';
import { brandCss } from '@/utils/brandColor';

const STORAGE_KEY = 'branding';

const BrandingContext = createContext<Branding>(DEFAULT_BRANDING);

/** The look of the last visit, so that the page does not start in other colours */
function readLastBranding(): Branding {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<Branding>;
    return { ...DEFAULT_BRANDING, ...saved };
  } catch {
    return DEFAULT_BRANDING;
  }
}

/** Gives the whole app the name, icon and colour that an admin saved. */
export function BrandingProvider({ children }: { children: ReactNode }) {
  const [last] = useState(readLastBranding);
  const { data } = useBrandingSettings();
  const branding = data ?? last;

  useEffect(() => {
    if (!data) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Full or blocked storage: the next visit starts with the Qyntra look for a moment
    }
  }, [data]);

  useEffect(() => {
    document.title = branding.appName;
  }, [branding.appName]);

  useEffect(() => {
    let icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!icon) {
      icon = document.createElement('link');
      icon.rel = 'icon';
      document.head.append(icon);
    }
    icon.type = branding.logo ? 'image/png' : 'image/svg+xml';
    icon.href = branding.logo ?? '/favicon.svg';
  }, [branding.logo]);

  return (
    <BrandingContext.Provider value={branding}>
      {branding.primaryColor !== DEFAULT_BRANDING.primaryColor && (
        <style>{brandCss(branding.primaryColor)}</style>
      )}
      {children}
    </BrandingContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export const useBranding = () => useContext(BrandingContext);
