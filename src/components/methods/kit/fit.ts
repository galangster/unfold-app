import { TextCap, Type } from '@/constants/typography';

/** What a line on a method's page is, which decides its face. */
export type LineKind =
  /** The Bible's own words. */
  | 'quote'
  /** The page's words, to be read. */
  | 'own'
  /** Where a quote stands, or a label. */
  | 'from';
export interface Line { kind: LineKind; text: string }
export const quote = (text: string): Line => ({ kind: 'quote', text });
export const own = (text: string): Line => ({ kind: 'own', text });
export const from = (text: string): Line => ({ kind: 'from', text });

/** Largest first. Each is a preset, so every size on a page is one the app has. */
const QUOTES = [Type.block.title.display, Type.block.title['4xl'], Type.block.title.hero, Type.block.title.headline, Type.block.title['2xl'], Type.block.title.xl, Type.block.title.lg];
const OWN = [Type.read.text.xl, Type.read.text.lg, Type.read.text.body, Type.block.text.base, Type.block.text.sm];
const FROM = Type.block.text.sm;
/** The share of its size one letter takes, on average, a little generous. */
const WIDE = { quote: 0.45, own: 0.53, from: 0.53 } as const;
/** The largest sizes belong to a page this wide. */
const ROOMY = 500;
/** The count of letters is a little generous, so this much over a box still stands in it. */
const OVER = 1.08;
/** How far apart lines of a stack stand: a quote from what is said of it, and a quote from where it stands. */
export const STACK_GAP = 12;

/** How many lines words take at this size, broken only between words. */
export const linesOf = (text: string, letters: number): number => {
  let lines = 1;
  let used = 0;
  for (const word of text.split(' ')) {
    if (used > 0 && used + 1 + word.length > letters) {
      lines += 1;
      used = word.length;
    } else used += (used > 0 ? 1 : 0) + word.length;
    if (word.length > letters) lines += Math.floor(word.length / letters);
  }
  return lines;
};

type Preset = { fontFamily: string; fontSize: number; lineHeight: number };
export const presetFor = (kind: LineKind, quote: number, own: number): Preset => (kind === 'quote' ? QUOTES[quote] : kind === 'own' ? OWN[own] : FROM);

const tall = (line: Line, preset: Preset, width: number, scale: number) =>
  linesOf(line.text, width / (preset.fontSize * scale * WIDE[line.kind])) * preset.lineHeight * scale;

/**
 * The largest sizes at which every stack in `pages` fits the same box, so a
 * page never changes size as the reader goes through it. The quote gives way
 * first, then what is said of it. `fontScale` is the reader's own text size.
 * `fits` is false when even the smallest sizes run out of the box.
 */
export function fitStacks(pages: readonly (readonly Line[])[], width: number, height: number, fontScale: number): { quote: number; own: number; fits: boolean } {
  const big = Math.min(fontScale, TextCap.display);
  const small = Math.min(fontScale, TextCap.body);
  const start = width > ROOMY ? 0 : 1;
  const fits = (quote: number, own: number, room = height) => pages.every((lines) =>
    lines.reduce((sum, line) => sum + tall(line, presetFor(line.kind, quote, own), width, line.kind === 'quote' ? big : small), STACK_GAP * Math.max(0, lines.length - 1)) <= room);
  for (let step = 0; step < QUOTES.length + OWN.length; step += 1) {
    const quote = Math.min(QUOTES.length - 1, start + step);
    const own = Math.min(OWN.length - 1, start + Math.floor(step / 2));
    if (fits(quote, own)) return { quote, own, fits: true };
  }
  return { quote: QUOTES.length - 1, own: OWN.length - 1, fits: fits(QUOTES.length - 1, OWN.length - 1, height * OVER) };
}
