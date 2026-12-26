/**
 * The measures of the companion's message field.
 *
 * On one line it is a pill: the words sit in the middle, between the round
 * buttons. Once they need a second line they take the whole width, and the
 * buttons keep their places on a row of their own below. The buttons are
 * placed from the bottom, so they never move while the reader writes.
 */
import { FontSize } from '@/constants/fonts';
import { Size, Spacing, Stroke } from '@/constants/spacing';
import { TextCap } from '@/constants/typography';

/** The natural line of Inter, which a field uses when no line height is set. */
const LINE_RATIO = 1.21;

/** A button's round face, as far from the pill's end as from its edges, so both curves share a center. */
export const COMPOSER_FACE = Size.compact;
/** Inside the line around it. */
const ROOM = Size.field - Stroke.line * 2;
/** Between that line and a button's tap area. */
export const COMPOSER_EDGE = (ROOM - Size.touch) / 2;

/** Lines shown before the words scroll: fewer where the keyboard leaves little of the page. */
const LINES = 6;
const LINES_IN_A_LOW_WINDOW = 4;
const LOW_WINDOW = 700;

export interface ComposerMeasures {
  /** Above and below the words on one line, so they stand in the middle of the pill. */
  padding: number;
  /** The writing area's height on one line. */
  oneLine: number;
  /** A writing area taller than this holds more than one line. */
  wraps: number;
  /** The tallest the writing area gets. */
  tallest: number;
}

export function composerMeasures(fontScale: number, windowHeight: number): ComposerMeasures {
  const scale = Math.min(TextCap.app, Math.max(TextCap.fixed, Number.isFinite(fontScale) ? fontScale : 1));
  const line = FontSize.base * LINE_RATIO * scale;
  const padding = Math.max(Spacing['2'], Math.floor((ROOM - line) / 2));
  const lines = windowHeight < LOW_WINDOW ? LINES_IN_A_LOW_WINDOW : LINES;
  return {
    padding,
    oneLine: Math.max(ROOM, Math.ceil(line + padding * 2)),
    wraps: line * 1.5 + padding * 2,
    // Half a line more, so words that go on look cut and not finished.
    tallest: Math.round(line * (lines + 0.5) + padding),
  };
}
