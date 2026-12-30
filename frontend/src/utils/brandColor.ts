/**
 * Shades of the main colour that people can read. Spec: docs/specs/branding.md.
 * The API checks the light theme with the same numbers, in backend-py/src/platform/settings/branding.py.
 */

const MIN_CONTRAST = 4.5;
// --background of the light theme and --card of the dark theme in index.css
const LIGHT_PAGE = '#f8fafc';
const DARK_CARD = '#141f38';
// How much of the main colour --accent puts behind text
const LIGHT_TINT = 0.1;
const DARK_TINT = 0.15;

type Triple = [number, number, number];

const toRgb = (hex: string): Triple => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
];

function luminance(rgb: Triple): number {
  const [r, g, b] = rgb.map((channel) => {
    const c = channel / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastOf(a: Triple, b: Triple): number {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}

/** `share` of `color` over `page` */
function tint(color: Triple, page: Triple, share: number): Triple {
  return color.map((c, i) => c * share + page[i] * (1 - share)) as Triple;
}

function toHsl(hex: string): Triple {
  const [r, g, b] = toRgb(hex).map((channel) => channel / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  const lightness = (max + min) / 2;
  if (delta === 0) return [0, 0, lightness * 100];
  const sector =
    max === r ? ((g - b) / delta + 6) % 6 : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
  return [sector * 60, (delta / (1 - Math.abs(2 * lightness - 1))) * 100, lightness * 100];
}

function fromHsl([hue, saturation, lightness]: Triple): string {
  const l = lightness / 100;
  const a = (saturation / 100) * Math.min(l, 1 - l);
  const channel = (n: number) => {
    const k = (n + hue / 30) % 12;
    const value = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(value * 255)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${channel(0)}${channel(8)}${channel(4)}`;
}

/** The first shade that passes, going lighter (1) or darker (-1) */
function walk(hex: string, direction: 1 | -1, passes: (hex: string) => boolean): string {
  const [hue, saturation, start] = toHsl(hex);
  let shade = hex;
  for (let l = start + direction; !passes(shade) && l > 0 && l < 100; l += direction) {
    shade = fromHsl([hue, saturation, l]);
  }
  return shade;
}

export function contrast(a: string, b: string): number {
  return contrastOf(toRgb(a), toRgb(b));
}

/** The contrast where it is lowest in the light theme: on a highlighted menu item */
export function lightContrast(hex: string): number {
  const color = toRgb(hex);
  return contrastOf(color, tint(color, toRgb(LIGHT_PAGE), LIGHT_TINT));
}

export const isReadable = (hex: string) => lightContrast(hex) >= MIN_CONTRAST;

export const nearestReadable = (hex: string) => walk(hex, -1, isReadable);

/** The main colour in the dark theme: readable on a card, also where the card is highlighted */
export const darkShade = (hex: string) =>
  walk(hex, 1, (shade) => {
    const color = toRgb(shade);
    return contrastOf(color, tint(color, toRgb(DARK_CARD), DARK_TINT)) >= MIN_CONTRAST;
  });

/** Overrides for the colour tokens in index.css */
export function brandCss(hex: string): string {
  const token = (color: string) => {
    const [h, s, l] = toHsl(color).map((value) => Number(value.toFixed(1)));
    return `${h} ${s}% ${l}%`;
  };
  const tokens = (color: string, share: number) =>
    `--primary: ${token(color)}; --ring: ${token(color)}; ` +
    `--accent: ${token(color)} / ${share}; --accent-foreground: ${token(color)};`;
  return `:root { ${tokens(hex, LIGHT_TINT)} }\n.dark { ${tokens(darkShade(hex), DARK_TINT)} }`;
}
