/**
 * Unfold Typography Presets
 * Named text style presets combining fontFamily + fontSize + lineHeight.
 * Named "Typography" to avoid collision with React Native's TextStyle type.
 */

import { FontFamily, FontSize, Leading, Tracking } from './fonts';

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
  displayMd: {
    fontFamily: FontFamily.display,
    fontSize: FontSize.xl,
    lineHeight: Leading['26'],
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
    lineHeight: Leading['20'],
  },
  uiMd: {
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.sm,
    lineHeight: Leading['18'],
  },
  uiSm: {
    fontFamily: FontFamily.ui,
    fontSize: FontSize.xs,
    lineHeight: Leading['14'],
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
