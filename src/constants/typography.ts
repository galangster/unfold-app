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
    subhead: [24],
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

type Size = keyof typeof FontSize;
type Face = keyof typeof FACES;
type InterSize = keyof typeof LINE_HEIGHTS.inter;
type DisplaySize = keyof typeof LINE_HEIGHTS.display;
type Line = { fontFamily: string; fontSize: number };
type Block = Line & { lineHeight: number };

/** The four voices of the interface. `title` is the serif; the rest are Inter. */
export const FACES = {
  text: FontFamily.ui,
  medium: FontFamily.uiMedium,
  strong: FontFamily.uiSemiBold,
  title: FontFamily.display,
} as const;

const line = (face: Face) =>
  Object.fromEntries(
    Object.entries(FontSize).map(([size, fontSize]) => [size, { fontFamily: FACES[face], fontSize }]),
  ) as Record<Size, Line>;

const block = <S extends string>(face: Face, heights: Record<S, readonly number[]>, pick: 'close' | 'roomy') =>
  Object.fromEntries(
    Object.entries<readonly number[]>(heights).map(([size, options]) => [
      size,
      {
        fontFamily: FACES[face],
        fontSize: FontSize[size as Size],
        lineHeight: pick === 'close' ? options[0] : options[options.length - 1],
      },
    ]),
  ) as Record<S, Block>;

const wrapped = (pick: 'close' | 'roomy') => ({
  text: block<InterSize>('text', LINE_HEIGHTS.inter, pick),
  medium: block<InterSize>('medium', LINE_HEIGHTS.inter, pick),
  strong: block<InterSize>('strong', LINE_HEIGHTS.inter, pick),
  title: block<DisplaySize>('title', LINE_HEIGHTS.display, pick),
});

/**
 * Every text style a screen may use: how it wraps, then its face, then its size.
 * `...Type.block.text.sm` is small Inter over two or three lines.
 *
 * A screen never puts a face, a size and a line height together by hand, so a
 * pair that is not in LINE_HEIGHTS cannot be written. Color, alignment and
 * `letterSpacing: Tracking.…` sit beside the preset. The rule
 * `unfold/type-presets` holds every screen to this, and `eslint --fix` rewrites
 * a style typed by hand.
 *
 * `Typography` above keeps the names that belong to one job, such as the title
 * of a sheet. Use one of those first when it fits.
 */
export const Type = {
  /** Stays on one line: labels, buttons, counts. */
  line: { text: line('text'), medium: line('medium'), strong: line('strong'), title: line('title') },
  /** Wraps, close together: titles, notes under a control. */
  block: wrapped('close'),
  /** Wraps, with room: anything read rather than glanced at. */
  read: wrapped('roomy'),
} as const;

/** A change of size inside a running line. The words keep the face around them. */
export const InText = {
  /** The last letters of LORD, in a verse set at `FontSize.xl`. */
  smallCaps: { fontSize: FontSize.base, letterSpacing: Tracking.wider },
} as const;

/**
 * How far text may grow with the reader's text size, as `maxFontSizeMultiplier`.
 * AppText, WritingField and Input already stop at `app`; set one of these only
 * where the space is tighter. 0 means no limit, for a page that reflows.
 */
export const TextCap = {
  /** Drawn text, such as the letters on a cover, and a page with no room left for more. */
  fixed: 1,
  /** A label in a card that cannot get taller. */
  label: 1.14,
  /** A title in one. */
  display: 1.18,
  /** A few lines in one. */
  body: 1.28,
  /** The words on a control that sits beside others. */
  control: 1.35,
  app: 1.8,
} as const;
