import { useMemo } from 'react';
import { useWindowDimensions } from 'react-native';
import { Gap, Measure, Page, Size, Spacing } from '@/constants/spacing';
import { TextCap, Type } from '@/constants/typography';
import { useStage } from '../MethodChrome';

export interface Rect { x: number; y: number; width: number; height: number }

/** Under the header: the one line that says what to do, which may wrap once. */
const CUE = Spacing['14'];
/** What it takes on two lines at the reader's own text size. */
const cueAt = (fontScale: number) => Math.max(CUE, Spacing['2'] * 2 + Type.block.text.base.lineHeight * 2 * Math.min(fontScale, TextCap.control));
/** Where the last buttons come up. Kept free from the start, so nothing moves for them. */
const FOOT = Size.action + Size.touch + Spacing['5'];
/** On a small phone the buttons stand side by side. */
const LOW_FOOT = Size.action + Spacing['3'];
/** Side by side, the buttons come up between the two halves, so both stop well above them. */
const CLEAR = Spacing['10'];
/** At least this wide, and wider than tall: the picture and the words stand side by side. */
const ASIDE = 700;
/** The widest a picture is drawn, so its lines stay fine on a large tablet. */
const WIDEST = 720;

/** `inside` a rectangle, centered, no wider and no taller than this. */
export const centered = (inside: Rect, width: number, height = inside.height): Rect => {
  const w = Math.min(inside.width, width);
  const h = Math.min(inside.height, height);
  return { x: inside.x + (inside.width - w) / 2, y: inside.y + (inside.height - h) / 2, width: w, height: h };
};

/**
 * Where a method puts its picture and its words, on any screen. On a phone they
 * stand one over the other; on a tablet on its side they stand next to each
 * other. `art` is the picture's share of the height, and `tight` its share on a
 * small phone, where the words need more of it.
 */
export function useRoom({ art = 0.5, tight = art, wordsFirst = false, stacked = false }: {
  art?: number;
  tight?: number;
  wordsFirst?: boolean;
  /** The picture is the whole page, such as a land, so the words always lie over or under it. */
  stacked?: boolean;
} = {}) {
  const stage = useStage();
  const { fontScale } = useWindowDimensions();
  const { width, height, top, bottom, column, short } = stage;
  return useMemo(() => {
    const held = { width, height, top, bottom, column, short };
    const y = top + cueAt(fontScale);
    const below = short ? LOW_FOOT : FOOT;
    const aside = !stacked && width >= ASIDE && width > height;
    const free = Math.max(0, height - y - bottom - below - (aside ? CLEAR : 0));
    const all: Rect = { x: Page.gutter, y, width: width - Page.gutter * 2, height: free };
    const foot: Rect = { x: Page.gutter, y: y + free, width: all.width, height: below };
    if (aside) {
      const half = (width - Page.gutter * 2 - Gap.between) / 2;
      const left: Rect = { ...all, width: half };
      const right: Rect = { ...all, x: Page.gutter + half + Gap.between, width: half };
      return { ...held, aside, all, foot, art: left, words: centered(right, Measure.page) };
    }
    const gap = short ? Gap.inside : Spacing['5'];
    const drawn = Math.round((free - gap) * (short ? tight : art));
    const said = free - gap - drawn;
    const picture = centered({ ...all, y: wordsFirst ? y + said + gap : y, height: drawn }, WIDEST);
    const words = centered({ ...all, y: wordsFirst ? y : y + drawn + gap, height: said }, Measure.page);
    return { ...held, aside, all, foot, art: picture, words };
  }, [art, bottom, column, fontScale, height, short, stacked, tight, top, width, wordsFirst]);
}
export type Room = ReturnType<typeof useRoom>;

/** A drawing made at one size, laid into a rectangle at another, whole and centered. */
export function fitView(view: readonly [number, number], into: Rect) {
  const scale = Math.min(into.width / view[0], into.height / view[1]);
  const x = into.x + (into.width - view[0] * scale) / 2;
  const y = into.y + (into.height - view[1] * scale) / 2;
  return { scale, x, y, at: (px: number, py: number) => ({ x: x + px * scale, y: y + py * scale }) };
}
export type View2D = ReturnType<typeof fitView>;
