/**
 * Unfold Border Radius System
 * Standardized radius tiers for consistent rounding.
 */

export const Radius = {
  none: 0,
  /** Thin bars, progress tracks and dividers. */
  bar: 2,
  xs: 4,
  tag: 6,
  sm: 8,
  md: 12,
  card: 14,
  lg: 16,
  xl: 20,
  '2xl': 24,
  /** Small interactive chips/icon wells — formalizes the de facto 10 used across settings rows. */
  chip: 10,
  /** Half of `Size.field`: a field on one line is a pill, and stays round at the corners as it grows. */
  pill: 26,
  full: 999,
} as const;

/**
 * Corners by job. Screens use these, so one kind of thing can change shape
 * without moving another. Sizes in a group run from the outermost in.
 */
export const Corner = {
  /** A card that leads its screen, or a panel floating over it. */
  cardLead: Radius.xl,
  /** A standing panel, or a group of settings. */
  cardPanel: Radius.lg,
  /** The usual card in a list. */
  card: Radius.card,
  /** A card or block inside another. */
  cardNested: Radius.md,
  row: Radius.chip,
  rowTight: Radius.sm,

  /** Writing areas that are most of the screen. */
  fieldLead: Radius.xl,
  fieldLarge: Radius.lg,
  field: Radius.md,
  /** The message field in the companion. */
  fieldRound: Radius.pill,

  /** The main button on a screen: fully round. */
  buttonMain: Radius.full,
  buttonLarge: Radius['2xl'],
  button: Radius.lg,
  buttonCompact: Radius.md,
  buttonSmall: Radius.sm,
  /** Icon buttons that aren't full circles. */
  iconButtonLarge: Radius.xl,
  iconButton: Radius.lg,

  /** The tinted square behind an icon. */
  wellLarge: Radius.lg,
  well: Radius.md,
  wellSmall: Radius.chip,

  chip: Radius.xl,
  chipPanel: Radius.lg,
  chipCell: Radius.chip,
  chipSmall: Radius.sm,
  badgeLarge: Radius.md,
  badge: Radius.tag,

  sheet: Radius['2xl'],
  menu: Radius.md,
  toast: Radius.xl,
  /** The reader's own message, and the corner that points at them. */
  bubble: Radius.xl,
  bubbleTail: Radius.sm,

  /** Progress bars. */
  track: Radius.bar,
  trackThick: Radius.xs,
} as const;
