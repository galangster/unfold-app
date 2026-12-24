import { pickFromBag } from '@/lib/variation-bag';

/**
 * What waits behind a new day's curtain. Each is a moment before morning:
 * faint lines, most of their light down where the curtain is lifted from, and
 * more of it the further up a finger takes it.
 * `morning-lines` draws them.
 */
export const MORNINGS = {
  /** "The path of the righteous is like the first gleam of dawn." */
  dawn: 'Proverbs 4:18',
  /** "A new and living way opened for us through the curtain." */
  curtain: 'Hebrews 10:20',
  /** "The Spirit of God was hovering over the surface of the waters." */
  waters: 'Genesis 1:2',
  /** "The Sun of Righteousness will rise with healing in its wings." */
  rays: 'Malachi 4:2',
} as const;
export type Morning = keyof typeof MORNINGS;

const ALL = Object.keys(MORNINGS) as Morning[];

/** The curtain of one day of a series: every one before any comes back, and the same one each time the day is opened. */
export const morningFor = (seriesId: string, day: number): Morning =>
  pickFromBag(ALL, `${seriesId}|morning`, Math.max(0, day - 1)) ?? ALL[0];
