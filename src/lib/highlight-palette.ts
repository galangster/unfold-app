import { HIGHLIGHT_COLORS } from '@/constants/bible-highlight-colors';
import type { BibleHighlightColor, HighlightColor } from '@/lib/store';

export type HighlightKey = HighlightColor | BibleHighlightColor;

/** Solid swatch for a color; unknown or missing colors (synced data) fall back to yellow. */
export function highlightSwatch(color: string | null | undefined): string {
  return (HIGHLIGHT_COLORS.find((swatch) => swatch.key === color) ?? HIGHLIGHT_COLORS[0]).color;
}
