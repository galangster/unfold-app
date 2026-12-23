import { BOOK_CLOTH, BOOK_FOIL, BOOK_INK, BOOK_PAPER } from '@/constants/palettes';

/** Version 1 cover identity. Keep this salt and palette order stable. */
const COVER_IDENTITY_VERSION = "unfold-series-cover-v1:";

export interface SeriesCover {
  /** Zero-based index into the twenty accepted ornament families. */
  variant: number;
  cloth: string;
  gold: string;
  /** The title and dates: at least 4.5:1 on the cloth. */
  ink: string;
  paper: string;
}

/** The cloths too pale for light foil, and those where light foil is under 4.5:1. */
const PALE_CLOTHS = [1, 9, 15];
const MID_CLOTHS = [0, 3, 6, 7, 8, 11, 14, 18, 19];

/** FNV-1a over immutable identity. Titles, dates, and shelf order do not participate. */
export function getSeriesCover(id: string): SeriesCover {
  const identity = COVER_IDENTITY_VERSION + id;
  let hash = 0x811c9dc5;
  for (let index = 0; index < identity.length; index += 1) {
    hash = Math.imul(hash ^ identity.charCodeAt(index), 0x01000193) >>> 0;
  }
  const variant = hash % BOOK_CLOTH.length;
  return {
    variant,
    cloth: BOOK_CLOTH[variant],
    gold: PALE_CLOTHS.includes(variant) ? BOOK_FOIL.dark : BOOK_FOIL.light,
    ink: PALE_CLOTHS.includes(variant) ? BOOK_INK.dark : MID_CLOTHS.includes(variant) ? BOOK_INK.pale : BOOK_FOIL.light,
    paper: BOOK_PAPER,
  };
}
