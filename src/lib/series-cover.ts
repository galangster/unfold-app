import { BOOK_CLOTH, BOOK_FOIL, BOOK_PAPER } from '@/constants/palettes';

/** Version 1 cover identity. Keep this salt and palette order stable. */
const COVER_IDENTITY_VERSION = "unfold-series-cover-v1:";

export interface SeriesCover {
  /** Zero-based index into the twenty accepted ornament families. */
  variant: number;
  cloth: string;
  gold: string;
  paper: string;
}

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
    gold: [1, 9, 15].includes(variant) ? BOOK_FOIL.dark : BOOK_FOIL.light,
    paper: BOOK_PAPER,
  };
}
