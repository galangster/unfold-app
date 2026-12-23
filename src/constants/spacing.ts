/**
 * Unfold Spacing System
 * 8px base scale with half-steps for common values.
 * Matches Tailwind naming convention.
 */

export const Spacing = {
  '0': 0,
  px: 1,
  '0.5': 2,
  '1': 4,
  '1.5': 6,
  '2': 8,
  '2.5': 10,
  '3': 12,
  '3.5': 14,
  '4': 16,
  '5': 20,
  '6': 24,
  '7': 28,
  '8': 32,
  '9': 36,
  '10': 40,
  '12': 48,
  /** Minimum touch target. */
  '11': 44,
  '14': 56,
  '16': 64,
  // Page-level clearances (docks, tab bar, hero space)
  '20': 80,
  '24': 96,
  '32': 128,
  '40': 160,
  '48': 192,
} as const;

/** Icon sizes in px. */
export const IconSize = {
  xs: 12,
  sm: 14,
  md: 16,
  lg: 18,
  xl: 20,
  '2xl': 24,
  '3xl': 28,
  '4xl': 32,
  '5xl': 40,
  '6xl': 48,
  '7xl': 64,
} as const;

/** Room under a writing surface so the last line clears the keyboard. */
export const KEYBOARD_CLEARANCE = 300;

/** `activeOpacity` for touchables. */
export const PressOpacity = {
  /** Backdrops and controls with their own pressed state. */
  none: 1,
  /** Large surfaces such as cards. */
  soft: 0.85,
  /** Buttons, rows, icons and links. */
  default: 0.7,
} as const;
