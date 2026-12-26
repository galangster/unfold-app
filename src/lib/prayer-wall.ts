/**
 * Where everything stands on the wall of prayers. The wall has its own units
 * (`NICHE`), the drawing and the words over it are both placed from here, and
 * the light is only drawn for the rows that can be seen.
 */

/** One niche with its lamp, in the wall's units. */
export const NICHE = { width: 122, /** From the top of its cell down to its sill. */ sill: 118, /** The middle of it. */ middle: 72, tall: 94, wide: 72 } as const;
/** The words under a niche: two lines, and the space around them. */
const WORDS = { above: 8, below: 12 } as const;
/** How many lamps the drawing is given at once. It works through all of them for every point, so a phone gets fewer. */
export const PLACES = { phone: 15, wide: 24 } as const;
/** From here on a page is a wide one. */
export const WIDE = 600;
/** Where the light goes out (points): below the header, and above the page's foot, where the words go a little sooner. From the top, and from the bottom. And this far before what stays clear at a side. */
export const FADES = { light: { head: [-24, 8], foot: [150, 70], side: 44 }, words: { head: [0, 28], foot: [150, 96] } } as const;
/** How large the wall would like to be. */
const LIKES = { phone: 1.1, wide: 1.5 } as const;
/** Smaller than this share of it is too small. */
const ENOUGH = 0.75;
/** How much of the page one niche fills when it is near. */
const NEAR = { tall: 0.296, wide: 0.62, low: 0.24 } as const;
/** Where its middle stands, as a share of the page's height. */
const STANDS = { tall: 0.335, low: 0.285 } as const;
/** A page this low gives the lamp less room, so the words under it have enough. */
const LOW = 700;

export interface WallLayout {
  /** Wide enough for more lamps and larger words. */
  wide: boolean;
  columns: number;
  /** How many rows are drawn at once. */
  rows: number;
  places: number;
  /** Points to a unit, with the whole wall in view and with one niche near. */
  scale: number;
  near: number;
  /** Where the near one's middle stands (points from the top). */
  stands: number;
  /** The page is a low one, with little room for words. */
  low: boolean;
  /** One cell, in points. */
  cell: { width: number; height: number };
  /** The middle of the room it has: beside the menu, where that stands at the page's side. */
  middle: number;
  /** Where the light comes in at the left (from, to) and goes out at the right (from, to). Beyond the page where nothing has to stay clear. */
  sideFades: [number, number, number, number];
  /** Where the first column begins, and where the wall begins under the header. */
  left: number;
  top: number;
  /** From the top of a cell to its words. */
  words: number;
  width: number;
  height: number;
}

export function wallLayout({ width, height, sides, top, lineHeight, gutter }: {
  width: number;
  height: number;
  /** What has to stay clear at the page's sides, such as the menu on a closed iPhone Duo. */
  sides: { left: number; right: number };
  /** Where the header ends. */
  top: number;
  /** Of the words under a niche, as large as the reader has them. */
  lineHeight: number;
  gutter: number;
}): WallLayout {
  const room = width - sides.left - sides.right;
  const wide = room >= WIDE;
  const places = wide ? PLACES.wide : PLACES.phone;
  const likes = wide ? LIKES.wide : LIKES.phone;
  const cellHeight = (scale: number) => Math.round(NICHE.sill * scale + WORDS.above + lineHeight * 2 + WORDS.below);
  // Large words need wider cells.
  const most = lineHeight > 34 && !wide ? 2 : wide ? 5 : 3;
  const options = Array.from({ length: most - 1 }, (_, i) => {
    const columns = i + 2;
    const rows = Math.floor(places / columns);
    const scale = Math.min(likes, (room - gutter * 2) / (columns * NICHE.width));
    // One row more than the page is tall, since the top one may be half gone.
    return { columns, rows, scale, lit: (rows - 1) * cellHeight(scale) >= height - top - FADES.words.foot[1] };
  });
  const lit = options.filter((option) => option.lit);
  // As many lamps in a row as stand there at nearly the size they like.
  const large = lit.filter((option) => option.scale >= likes * ENOUGH);
  const { columns, rows, scale } = large[large.length - 1] ?? lit[0] ?? options[0];
  const cell = { width: NICHE.width * scale, height: cellHeight(scale) };
  const low = height < LOW;
  const middle = sides.left + room / 2;
  return {
    wide, columns, rows, places, scale, low,
    stands: height * (low ? STANDS.low : STANDS.tall),
    near: Math.min((height * (low ? NEAR.low : NEAR.tall)) / NICHE.tall, (room * NEAR.wide) / NICHE.wide),
    cell,
    middle,
    sideFades: [
      sides.left ? sides.left : -2, sides.left ? sides.left + FADES.light.side : -1,
      sides.right ? width - sides.right - FADES.light.side : width + 1, sides.right ? width - sides.right : width + 2,
    ],
    left: middle - (cell.width * columns) / 2,
    top,
    words: NICHE.sill * scale + WORDS.above,
    width, height,
  };
}

/** The first row that has to be drawn when the page begins this far down the wall (points). */
export const firstRow = (from: number, cellHeight: number, rows: number, all: number) => {
  'worklet';
  return Math.max(0, Math.min(Math.floor(from / cellHeight), all - rows));
};

/** How tall the whole wall is, with room under it. */
export const wallHeight = (cells: number, { columns, cell }: Pick<WallLayout, 'columns' | 'cell'>) => Math.ceil(cells / columns) * cell.height;

/** How far to scroll so that a cell is well in view: not at all where it already is. */
export function scrollTo(index: number, scroll: number, cells: number, layout: WallLayout, foot: number): number {
  const row = Math.floor(index / layout.columns) * layout.cell.height;
  const room = layout.height - layout.top - foot;
  const most = Math.max(0, wallHeight(cells, layout) - room);
  const at = Math.min(Math.max(scroll, 0), most);
  if (row >= at && row + layout.cell.height <= at + room) return at;
  return Math.min(most, Math.max(0, row - (room - layout.cell.height) / 2));
}

/** What tells one lamp from another, from 1 on: its flame's sway, and which morning it opens on. */
export function lampSeed(key: string): number {
  let hash = 7;
  for (let i = 0; i < key.length; i += 1) hash = (hash * 31 + key.charCodeAt(i)) % 100003;
  // Ids made one after another still get lamps of their own.
  return 1 + ((hash * 7919) % 3000) / 100;
}

/** How much smaller it is while the keyboard is up. */
export const RAISED = 0.72;
/** On the way to a lamp the names and the rows under it are gone by here, and on the way back the wall is clear of the page's title from here. As a share of the way, reached by `Lamps.words`. */
export const GIVES_WAY = 0.2;
/** From the middle of a niche to its sill and to its top, in the wall's units. */
export const NEAR_SILL = NICHE.sill - NICHE.middle;
const TO_TOP = NICHE.tall - NEAR_SILL;

/** Where the near lamp's middle stands (points from the top of the page). `raised` goes from 0 to 1 as it makes room for the keyboard. */
export const nearMiddle = ({ stands, top, near }: Pick<WallLayout, 'stands' | 'top' | 'near'>, raised: number) => {
  'worklet';
  const rests = Math.max(stands, top + TO_TOP * near);
  return rests + (top + TO_TOP * near * RAISED - rests) * raised;
};

/** And its sill, which the words stand under. */
export const nearSill = (layout: Pick<WallLayout, 'stands' | 'top' | 'near'>, raised: number) => {
  'worklet';
  return nearMiddle(layout, raised) + NEAR_SILL * layout.near * (1 + (RAISED - 1) * raised);
};

/** Whether a lamp on the wall comes up from well below where its words will stand, and so goes by there. */
export const passesWords = (index: number, scroll: number, layout: WallLayout, raised: number) => {
  const { columns, cell, scale, top } = layout;
  const sill = top + Math.floor(index / columns) * cell.height + NICHE.sill * scale - scroll;
  return sill > nearSill(layout, raised) + cell.height / 4;
};
