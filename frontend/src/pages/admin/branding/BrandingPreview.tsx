import type { Branding } from '@/config/brand.config';
import { darkShade } from '@/utils/brandColor';

/** Fixed colours, because each preview shows its own theme whatever the page uses. */
const THEMES = {
  light: {
    label: 'Light theme',
    page: '#f8fafc',
    card: '#ffffff',
    text: '#0f172a',
    muted: '#64748b',
    // 10% and 15% opacity, as --accent has
    tint: '1a',
  },
  dark: {
    label: 'Dark theme',
    page: '#0f172a',
    card: '#141f38',
    text: '#f8fafc',
    muted: '#94a3b8',
    tint: '26',
  },
};

export function BrandingPreview({
  branding,
  theme,
}: {
  branding: Branding;
  theme: 'light' | 'dark';
}) {
  const { label, page, card, text, muted, tint } = THEMES[theme];
  const { appName, tagline, logo, primaryColor } = branding;
  const primary = theme === 'dark' ? darkShade(primaryColor) : primaryColor;

  return (
    <figure aria-label={label} className="space-y-2">
      <figcaption className="text-sm text-muted-foreground">{label}</figcaption>
      <div
        className="overflow-hidden rounded-lg border border-border text-sm"
        style={{ background: page, color: text }}
      >
        <div className="flex items-center gap-2.5 px-4 py-2" style={{ background: card }}>
          {logo ? (
            <img src={logo} alt="" className="h-9 w-9 shrink-0 object-contain" />
          ) : (
            <span
              aria-hidden="true"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg font-bold"
              style={{ background: primary, color: page }}
            >
              {[...appName][0]?.toUpperCase()}
            </span>
          )}
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-base font-semibold">{appName}</span>
            <span className="block text-xs" style={{ color: muted }}>
              {tagline}
            </span>
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3 p-4">
          <span
            className="rounded-lg px-4 py-2 font-semibold"
            style={{ background: primary, color: page }}
          >
            Button
          </span>
          <span
            className="rounded-md px-3 py-1.5"
            style={{ background: `${primary}${tint}`, color: primary }}
          >
            Menu item
          </span>
          <span style={{ color: primary }}>Link</span>
        </div>
      </div>
    </figure>
  );
}
