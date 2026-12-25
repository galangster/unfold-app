/**
 * Unfold Color System
 * Single source of truth for all colors in the app.
 * Supports both dark and light themes.
 */

// Color theme interface - defines the shape of all themes
export interface ColorTheme {
  // Primary backgrounds
  background: string;
  backgroundPure: string;
  backgroundElevated: string;

  // Text hierarchy — use each token only in its contrast role
  /** Body copy. Dark 17.49:1 / light 16.66:1 on `background`. */
  text: string;
  /** Readable meta (12–15px). Dark 6.56:1 / light 5.94:1. Use this for real secondary copy. */
  textMuted: string;
  /** Icons only. Dark 3.46:1 / light 3.88:1 — fails 4.5:1 as text. */
  textSubtle: string;
  /** Non-text chrome. Dark 2.04:1 / light 2.52:1. */
  textHint: string;

  // Interactive elements
  inputBackground: string;
  inputBackgroundFocused: string;
  buttonBackground: string;
  buttonBackgroundPressed: string;

  // Fills — ink tints for controls that sit inside a surface
  /** Resting fill for segmented controls, list rows and setting groups. */
  fillSubtle: string;
  /** Selected segment or option inside a `fillSubtle` group. */
  fillSelected: string;

  // Borders
  border: string;
  borderFocused: string;
  borderStrong: string;

  // Glass effect (for liquid glass menu)
  glassBackground: string;
  glassBorder: string;

  // Accent (minimal use)
  accent: string;
  /**
   * Ink on accent fills. Same value as `background` so filled accent
   * controls do not paint white on gold (2.34:1). Dark 8.48:1 / light 5.60:1
   * on the theme accent.
   */
  contrastText?: string;

  // Status
  success: string;
  error: string;
}

/** A color at a strength, written as `rgba()`. `alpha()` does this for a color of the theme. */
function tint(hex: string, strength: number): string {
  const value = parseInt(hex.slice(1), 16);
  return `rgba(${value >> 16}, ${(value >> 8) & 255}, ${value & 255}, ${strength})`;
}

// What each theme is mixed from. Its quiet words, fills and lines are strengths of
// one ink, so changing the ink here changes them all.
const NIGHT = '#0A0A0A';
const CREAM = '#F5F0EB';
const PAPER = '#FAF7F2';
const INK = '#1C1710';
/** The ink in fills on paper. It is browner than the words, which would lie on it as gray. */
const SEPIA = '#60481C';

// Dark theme (default)
export const DarkColors: ColorTheme = {
  // Primary backgrounds
  background: NIGHT,
  backgroundPure: '#000000',
  backgroundElevated: '#141210',

  // Text hierarchy
  text: CREAM,
  textMuted: tint(CREAM, 0.6),
  textSubtle: tint(CREAM, 0.4),
  textHint: tint(CREAM, 0.25),

  // Interactive elements
  fillSubtle: tint(CREAM, 0.055),
  fillSelected: tint(CREAM, 0.16),
  inputBackground: tint(CREAM, 0.05),
  inputBackgroundFocused: tint(CREAM, 0.08),
  buttonBackground: tint(CREAM, 0.08),
  buttonBackgroundPressed: tint(CREAM, 0.14),

  // Borders
  border: tint(CREAM, 0.08),
  borderFocused: tint(CREAM, 0.18),
  borderStrong: tint(CREAM, 0.28),

  // Glass effect (for liquid glass menu)
  glassBackground: tint(CREAM, 0.12),
  glassBorder: tint(CREAM, 0.18),

  // Accent - warm gold (the signature)
  accent: '#C8A55C',
  contrastText: NIGHT,

  // Status
  success: 'rgba(74, 222, 128, 0.9)',
  error: 'rgba(248, 113, 113, 0.9)',
};

// Light theme - warm, paper-like aesthetic
export const LightColors: ColorTheme = {
  // Primary backgrounds - warm cream/paper tones
  background: PAPER,
  backgroundPure: '#FFFFFF',
  backgroundElevated: '#FFFFFF',

  // Text hierarchy - warm dark tones
  text: INK,
  textMuted: tint(INK, 0.68),
  textSubtle: tint(INK, 0.55),
  textHint: tint(INK, 0.4),

  // Interactive elements
  fillSubtle: tint(INK, 0.045),
  fillSelected: tint(INK, 0.1),
  inputBackground: tint(SEPIA, 0.08),
  inputBackgroundFocused: tint(SEPIA, 0.12),
  buttonBackground: tint(SEPIA, 0.13),
  buttonBackgroundPressed: tint(SEPIA, 0.18),

  // Borders
  border: tint(INK, 0.1),
  borderFocused: tint(INK, 0.18),
  borderStrong: tint(INK, 0.25),

  // Glass effect
  glassBackground: 'rgba(255, 255, 255, 0.9)',
  glassBorder: tint(INK, 0.08),

  // Accent - deep warm gold for light mode. 5.60:1 on cream and 4.5:1 on a
  // 15% wash of itself, which is how selected chips and callouts use it.
  accent: '#78602B',
  contrastText: PAPER,

  // Status
  success: 'rgba(34, 197, 94, 0.9)',
  // 5.90:1 on the page and 4.58:1 on a 15% wash of itself, which is how the
  // Delete action uses it.
  error: 'rgba(184, 18, 30, 0.95)',
};

/**
 * Accent choices (premium feature). Every value holds 4.5:1 as text on the page,
 * on a 15% wash of itself, and as a button fill; accent-contrast.test.ts checks each one.
 */
export type AccentThemeId = 'gold' | 'ocean' | 'rose' | 'forest' | 'lavender' | 'ember' | 'slate';

export interface AccentTheme {
  id: AccentThemeId;
  name: string;
  dark: string;
  light: string;
}

export const ACCENT_THEMES: AccentTheme[] = [
  { id: 'gold', name: 'Gold', dark: DarkColors.accent, light: LightColors.accent },
  { id: 'ocean', name: 'Ocean', dark: '#5B9BD5', light: '#366794' },
  { id: 'rose', name: 'Rose', dark: '#D4828F', light: '#934E5D' },
  { id: 'forest', name: 'Forest', dark: '#6DAF7B', light: '#3C6E48' },
  { id: 'lavender', name: 'Lavender', dark: '#9B8EC4', light: '#675A9A' },
  { id: 'ember', name: 'Ember', dark: '#D4895C', light: '#8B5635' },
  { id: 'slate', name: 'Slate', dark: '#7796C5', light: '#395D93' },
];

/**
 * Fixed inks and scrims for surfaces that do not follow the theme: photos,
 * camera and video, modal scrims, and always-dark art.
 */
export const Fixed = {
  /** Words of Jesus. Theme pairs, because they sit on the reading page. */
  redLetterDark: '#EE8E80',
  redLetterLight: '#C0392B',
  /** Verse that is currently selected, on the selection overlay. */
  white: '#FFFFFF',
  black: '#000000',
  /** Behind sheets and dialogs. */
  scrim: 'rgba(0, 0, 0, 0.5)',
  /** Behind full-screen previews and lock states. */
  scrimStrong: 'rgba(0, 0, 0, 0.7)',
  /** Floating toolbars and toasts on dark pages. */
  toolbarDark: 'rgba(30, 30, 30, 0.95)',
  toolbarDarkRaised: 'rgba(60, 60, 60, 0.95)',
} as const;

// Default export for backwards compatibility - will be overridden by theme context
export const Colors = DarkColors;

// Helper to create a color theme with a custom accent
export function createThemedColors(base: ColorTheme, accent: string): ColorTheme {
  return { ...base, accent };
}

// Navigation themes
export const DarkNavigationTheme = {
  dark: true,
  colors: {
    primary: DarkColors.text,
    background: DarkColors.background,
    card: DarkColors.background,
    text: DarkColors.text,
    border: DarkColors.border,
    notification: DarkColors.accent,
  },
  fonts: {
    regular: {
      fontFamily: 'System',
      fontWeight: '400' as const,
    },
    medium: {
      fontFamily: 'System',
      fontWeight: '500' as const,
    },
    bold: {
      fontFamily: 'System',
      fontWeight: '700' as const,
    },
    heavy: {
      fontFamily: 'System',
      fontWeight: '800' as const,
    },
  },
};

export const LightNavigationTheme = {
  dark: false,
  colors: {
    primary: LightColors.text,
    background: LightColors.background,
    card: LightColors.background,
    text: LightColors.text,
    border: LightColors.border,
    notification: LightColors.accent,
  },
  fonts: {
    regular: {
      fontFamily: 'System',
      fontWeight: '400' as const,
    },
    medium: {
      fontFamily: 'System',
      fontWeight: '500' as const,
    },
    bold: {
      fontFamily: 'System',
      fontWeight: '700' as const,
    },
    heavy: {
      fontFamily: 'System',
      fontWeight: '800' as const,
    },
  },
};

// Legacy export for backwards compatibility
export const NavigationTheme = DarkNavigationTheme;
