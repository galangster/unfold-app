/**
 * Unfold Tints
 * How strong a color is when it is laid over the page: `alpha(colors.accent, Tint.soft)`.
 * One scale for the accent, the ink and the status colors, so a warmer or
 * quieter app is an edit here.
 */

export const Tint = {
  /** Behind a whole block, felt more than seen. */
  whisper: 0.04,
  faint: 0.06,
  /** Resting fill of a badge, chip or icon well. */
  soft: 0.08,
  fill: 0.1,
  /** A pressed or chosen fill. */
  firm: 0.12,
  /** The strongest fill that text in the same color stays readable on (4.5:1). */
  wash: 0.15,
  /** A line around a tinted block. */
  line: 0.18,
  lineStrong: 0.22,
  edge: 0.25,
  /** A line around something chosen. */
  ring: 0.3,
  /** Decoration: glows, tracks and marks that carry no words. */
  bold: 0.4,
  heavy: 0.55,
} as const;

/** How much of the page a surface hides when content runs beneath it. */
export const Veil = {
  half: 0.5,
  /** A frosted panel, which blurs what is under it as well. */
  glassDark: 0.56,
  /** Quieter words over a picture. */
  muted: 0.65,
  glass: 0.8,
  strong: 0.85,
  dense: 0.9,
  nearly: 0.95,
} as const;
