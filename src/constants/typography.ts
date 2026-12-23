/**
 * Unfold Typography Presets
 * Named text style presets combining fontFamily + fontSize + lineHeight.
 * Named "Typography" to avoid collision with React Native's TextStyle type.
 */

import { FontFamily, FontSize, Leading, Tracking } from './fonts';

/**
 * The line heights each size may use. The first is for a label, a button or a
 * title; the last is for reading. A label on one line may leave it out.
 * `src/lib/__tests__/type-scale.test.ts` holds every screen to this table.
 */
export const LINE_HEIGHTS = {
  inter: {
    micro: [14, 16],
    xs: [16, 18],
    footnote: [18, 20],
    sm: [20, 22],
    subhead: [22, 24],
    base: [22, 24, 26],
    body: [22, 28],
    lg: [26, 30],
    xl: [24, 30],
    '2xl': [32],
    hero: [40],
  },
  display: {
    base: [24],
    body: [24],
    lg: [24, 28],
    xl: [28],
    '2xl': [30],
    headline: [36],
    hero: [38],
    '4xl': [40],
    display: [48],
    '5xl': [56],
    '7xl': [96],
    '8xl': [128],
  },
} as const;

export const Typography = {
  // Display — PP Editorial New for headings
  wordmark: {
    fontFamily: FontFamily.display,
    fontSize: FontSize['5xl'],
    letterSpacing: Tracking.display,
  },
  displayLg: {
    fontFamily: FontFamily.display,
    fontSize: FontSize.hero,
    lineHeight: Leading['38'],
    letterSpacing: Tracking.snug,
  },
  /** The title at the top of a screen that opens from another one. */
  screenTitle: {
    fontFamily: FontFamily.display,
    fontSize: FontSize.headline,
    lineHeight: Leading['36'],
  },
  /** The title of every bottom sheet. */
  sheetTitle: {
    fontFamily: FontFamily.display,
    fontSize: FontSize.xl,
    lineHeight: Leading['28'],
  },
  displayMd: {
    fontFamily: FontFamily.display,
    fontSize: FontSize.xl,
    lineHeight: Leading['28'],
  },

  // Body — Inter for reading content
  bodyMd: {
    fontFamily: FontFamily.body,
    fontSize: FontSize.base,
    lineHeight: Leading['24'],
  },

  // UI — Inter for buttons, labels, controls
  uiHero: {
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.body,
    lineHeight: Leading['22'],
    letterSpacing: Tracking.wide,
  },
  uiLg: {
    fontFamily: FontFamily.uiSemiBold,
    fontSize: FontSize.base,
    lineHeight: Leading['22'],
  },
  uiMd: {
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.sm,
    lineHeight: Leading['20'],
  },
  uiSm: {
    fontFamily: FontFamily.ui,
    fontSize: FontSize.xs,
    lineHeight: Leading['16'],
  },

  // Caption — smallest text
  caption: {
    fontFamily: FontFamily.ui,
    fontSize: FontSize.micro,
    lineHeight: Leading['16'],
  },

  // Section header — sentence case, replaces label+rule eyebrows above content groups
  sectionHeader: {
    fontFamily: FontFamily.uiSemiBold, // Inter_600SemiBold
    fontSize: FontSize.xl,
    lineHeight: Leading['24'],
    letterSpacing: Tracking.none,
  },
  // Card metadata — category/type info demoted BELOW card titles, Calm-style
  cardMeta: {
    fontFamily: FontFamily.ui, // Inter_400Regular
    fontSize: FontSize.xs,
    lineHeight: Leading['18'],
    letterSpacing: Tracking.none,
  },

  // Onboarding question headline — the single scale for every step question.
  // (Audit 2026-08-05: three ad hoc scales — 32/42, 32/40, 28/36 — drifted
  // against each other across ~30 steps.)
  onboardingHeadline: {
    fontFamily: FontFamily.display,
    fontSize: FontSize.headline,
    lineHeight: Leading['36'],
    letterSpacing: Tracking.snug,
  },

  // Relaxed reading body for conversational surfaces (companion thread).
  // One vertical rhythm for user AND assistant bubbles.
  bodyRelaxed: {
    fontFamily: FontFamily.body,
    fontSize: FontSize.base,
    lineHeight: Leading['26'],
    letterSpacing: Tracking.none,
  },

} as const;
