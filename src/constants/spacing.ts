/**
 * Unfold Spacing System
 * 8px base scale with half-steps for common values.
 * Matches Tailwind naming convention.
 */

import { StyleSheet } from 'react-native';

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
  // Page-level clearances (docks, the lamp, hero space)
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

/** Icon line weight, by job. */
export const IconWeight = {
  /** Most icons. */
  base: 'light',
  /** An icon that stands alone or carries a control. */
  firm: 'regular',
  /** Small marks, such as a check or an arrow, which the thin line would lose. */
  small: 'bold',
  /** On, saved or current. */
  on: 'fill',
} as const;

/** Line thickness in pt. */
export const Stroke = {
  /** The thinnest line the screen can draw: dividers. */
  hair: StyleSheet.hairlineWidth,
  /** Cards, fields and buttons. */
  line: 1,
  /** Something chosen or focused. */
  strong: 1.5,
  ring: 2,
  /** The edge of a drawn book. */
  fine: 0.5,
} as const;

/** Fixed sizes of controls in pt. */
export const Size = {
  /** The smallest area a finger can hit. Never lower it. */
  touch: 44,
  /** Icon wells, small round buttons and compact controls. */
  small: 32,
  compact: 36,
  medium: 40,
  /** Fields and short rows. */
  large: 48,
  field: 52,
  /** The main button on a screen. */
  action: 56,
  /** Rows that grow with their words, and fields of a few lines (`minHeight`). */
  row: 60,
  /** A row with a second line. */
  rowLarge: 64,
  /** A row that holds a round control. */
  rowTall: 68,
} as const;

/** The widest a thing grows, on a tablet or an open folding phone. A phone is narrower than most of these. */
export const Measure = {
  /** A first name beside a picture. */
  name: 76,
  /** One line of a title inside a floating pill. */
  pill: 160,
  /** A title or a line that should break early. */
  caption: 280,
  /** A short centered paragraph: an empty state, a note under a picture. */
  note: 320,
  /** The main button. */
  action: 360,
  /** A block of controls. */
  panel: 420,
  card: 480,
  /** A dialog, or a search bar across the page. */
  dialog: 520,
  /** The player dock, which holds a row of controls and a title. */
  dock: 528,
  /** A page of rows or words. */
  page: 600,
} as const;

/** `hitSlop`: how far past its edges a small control still answers. With its own size it makes `Size.touch`. */
export const Reach = {
  /** Controls side by side, which must not answer for each other. */
  tight: Spacing['1.5'],
  close: Spacing['2'],
  base: Spacing['2.5'],
  far: Spacing['3'],
} as const;

/** What sits over what (`zIndex`), from the page up. */
export const Layer = {
  base: 0,
  /** Over its neighbors, inside one card or row. */
  above: 1,
  over: 2,
  /** A mark or a button on a floating card. */
  lifted: 5,
  /** A bar the page scrolls beneath, and what sits on it. */
  bar: 10,
  onBar: 11,
  rail: 20,
  tabs: 40,
  menu: 50,
  /** Players, pills and bursts that float over the page. */
  float: 100,
  toast: 200,
  /** Covers the whole app. */
  cover: 1000,
  /** Hides the app from the app switcher. Nothing goes over it. */
  shield: 10000,
} as const;

/** The frame every screen shares. */
export const Page = {
  /** Space between content and the sides of the screen. */
  gutter: Spacing['6'],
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

/**
 * Proximity: things that belong together sit closer than things that don't.
 * The gap between groups is always at least twice the gap inside one.
 */
export const Gap = {
  /** Between a title and its line, a label and its control, a picture and its caption. */
  inside: Spacing['3'],
  /** Between one group and the next. */
  between: Spacing['8'],
} as const;
