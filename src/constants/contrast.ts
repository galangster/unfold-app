import { alpha } from '@/components/ui/utils/alpha';

/** WCAG AA for body text. */
export const MIN_TEXT_CONTRAST = 4.5;
export const INK_BLACK = '#000000';
export const INK_WHITE = '#FFFFFF';

/**
 * The wash behind anything selected. Accent text is held to 4.5:1 on a wash of
 * up to 15% (accent-contrast.test.ts), so nothing selected may go above that.
 */
export const selectedAccentSurface = (accent: string) => alpha(accent, 0.1);

function hexRgb(hex: string): [number, number, number] {
  const match = /^#([0-9A-Fa-f]{6})$/.exec(hex.trim());
  if (!match) {
    throw new Error(`Expected a 6-digit hex color, received ${hex}`);
  }
  const value = parseInt(match[1], 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function channelToLinear(channel: number): number {
  const value = channel / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexRgb(hex);
  return 0.2126 * channelToLinear(r) + 0.7152 * channelToLinear(g) + 0.0722 * channelToLinear(b);
}

export function contrastRatio(foreground: string, background: string): number {
  const first = relativeLuminance(foreground);
  const second = relativeLuminance(background);
  const [lighter, darker] = first > second ? [first, second] : [second, first];
  return (lighter + 0.05) / (darker + 0.05);
}

export function contrastInk(background: string): typeof INK_BLACK | typeof INK_WHITE {
  const black = contrastRatio(INK_BLACK, background);
  const white = contrastRatio(INK_WHITE, background);
  return white > black ? INK_WHITE : INK_BLACK;
}

const HEX_COLOR = /^#[0-9A-Fa-f]{6}$/;

/** Ink on an accent fill. Keep theme `contrastText` when it is AA; otherwise pick black or white. */
export function accentFillInk(accent: string, preferred: string): string {
  // A label must still render when a color is not a plain hex.
  if (!HEX_COLOR.test(accent) || !HEX_COLOR.test(preferred)) return preferred;
  if (contrastRatio(preferred, accent) >= MIN_TEXT_CONTRAST) return preferred;
  return contrastInk(accent);
}

/** The solid color `foreground` makes at `opacity` over `background`. */
export function compositeHex(foreground: string, background: string, opacity: number): string {
  const [fr, fg, fb] = hexRgb(foreground);
  const [br, bg, bb] = hexRgb(background);
  const clamped = Math.min(1, Math.max(0, opacity));
  const mix = (fore: number, back: number) => Math.round(fore * clamped + back * (1 - clamped));
  return `#${[mix(fr, br), mix(fg, bg), mix(fb, bb)]
    .map((channel) => channel.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()}`;
}

const RGBA_COLOR = /^rgba\((\d+), ?(\d+), ?(\d+), ?([\d.]+)\)$/;

/** The solid color a see-through fill makes on the page, for a fade that has to end in it. */
export function solidOver(fill: string, background: string): string {
  const parts = RGBA_COLOR.exec(fill);
  if (!parts || !HEX_COLOR.test(background)) return fill;
  const hex = parts.slice(1, 4).map((channel) => Number(channel).toString(16).padStart(2, '0')).join('');
  return compositeHex(`#${hex}`, background, Number(parts[4]));
}
