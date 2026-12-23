import { Page } from './spacing';

export const HERO_GROUND = {
  leftAlpha: 0.94, midAlpha: 0.72, midStop: 0.56, endStop: 0.92,
  featherTop: 20, featherBottom: 36,
  // Matches the Today page gutter, so art cannot show beside the copy.
  bleedLeft: Page.gutter,
  textMaxWidthPct: 86,
} as const;

export const GLASS = {
  blurIntensity: { dark: 40, light: 24 },
  tintAlpha: { dark: 0.34, light: 0.58 },
  androidTintAlpha: 0.9,
  borderAlpha: { dark: 0.10, light: 0.08 },
  highlightAlpha: { dark: 0.06, light: 0.45 },
} as const;
