import { linesOf } from '@/components/methods/kit/fit';
import { TextCap, Type } from '@/constants/typography';
import { FontSize } from '@/constants/fonts';
import { Spacing } from '@/constants/spacing';
import type { EveningLight, EveningVerse } from '@/lib/evening-words';

type Preset = { fontFamily: string; fontSize: number; lineHeight: number };
/** Largest first. */
const PRAYERS: readonly Preset[] = [Type.block.title.headline, Type.block.title['2xl'], Type.block.title.xl, Type.block.title.lg];
const VERSES: readonly Preset[] = [Type.read.text.xl, Type.read.text.lg, Type.read.text.body, Type.block.text.base];
/** The largest size belongs to a column this wide. */
const ROOMY = 400;
/** The share of its size one letter takes, on average, a little generous. */
const WIDE = { title: 0.45, text: 0.52 } as const;
/** A verse is never set wider than this, so its last line isn't one word. */
export const VERSE_COLUMN = 360;
/** A light's name. It may shrink to fit, but not under the smallest size words are set in. */
export const EVENING_NAME = Type.block.text.footnote;
export const NAME_SHRINKS = FontSize.xs / EVENING_NAME.fontSize;
/** "Tomorrow" is the widest word of the plain names (shares of the text's size). */
const WIDEST = 4.9;
/** Names grow with the reader's text only as far as that still stands under its light. */
export const nameGrows = (width: number) => Math.max(1, Math.min(TextCap.label, width / EVENING_NAME.fontSize / WIDEST));

/** About how wide a word is, a little generous (shares of the text's size). */
const wide = (word: string) => [...word].reduce((sum, letter) => (
  sum + (/[ijlI'’.,:;!]/.test(letter) ? 0.28 : /[ftr]/.test(letter) ? 0.38 : /[mwMW]/.test(letter) ? 0.9 : /[A-Z]/.test(letter) ? 0.7 : 0.6)
), 0);
const SPACE = 0.28;

/** What stands under a light: its own name on two lines, or the plain one. No word is broken, and only the reader's own words are cut short. */
export function nameUnder({ label, own, plain }: EveningLight, width: number, fontScale: number): string {
  if (!plain) return label;
  const room = width / EVENING_NAME.fontSize / Math.min(Math.max(fontScale, 1), nameGrows(width));
  const words = label.split(/\s+/).map(wide);
  if (words.some((word) => word > room)) return plain;
  let lines = 1;
  let at = 0;
  for (const word of words) {
    if (at && at + SPACE + word > room) {
      lines += 1;
      at = word;
    } else at += (at ? SPACE : 0) + word;
  }
  return own || lines <= 2 ? label : plain;
}
/** The line over a prayer, and the one under a verse. */
export const EVENING_LABEL = Type.line.medium.subhead;
export const LABEL_ROOM = Spacing['9'];

/** Every prayer in one size, so the page never changes as someone goes through it. Null when even the smallest runs out of the page. */
function largest(texts: readonly string[], presets: readonly Preset[], wide: number, box: { width: number; height: number }, scale: number): Preset | null {
  return presets.find((preset) => texts.every((text) => (
    linesOf(text, box.width / (preset.fontSize * scale * wide)) * preset.lineHeight * scale <= box.height
  ))) ?? null;
}

/** Sizes at which tonight's words fit this page, or null for someone who is better served by the plain page, which scrolls. */
export function eveningType({ lights, verse, box, fontScale }: {
  lights: readonly EveningLight[];
  verse: EveningVerse;
  box: { width: number; height: number };
  fontScale: number;
}): { prayer: Preset; verse: Preset } | null {
  const scale = Math.min(fontScale, TextCap.body);
  const room = { width: box.width, height: box.height - LABEL_ROOM * scale };
  const from = box.width > ROOMY ? 0 : 1;
  const prayer = largest(lights.map((light) => light.words), PRAYERS.slice(from), WIDE.title, room, scale);
  const said = largest([verse.text], VERSES, WIDE.text, { width: Math.min(room.width, VERSE_COLUMN), height: room.height + Spacing['8'] }, scale);
  return prayer && said ? { prayer, verse: said } : null;
}
