/**
 * One set of measurements for the shared verse card, in pixels of the image a
 * reader sends. The preview draws the same numbers scaled down, so what they
 * see is what arrives.
 */
export const SHARE_CARD = {
  width: 1080,
  height: 1920,
  insetX: 110,
  insetTop: 188,
  insetBottom: 110,
  dividerWidth: 188,
  dividerHeight: 4,
  dividerGap: 62,
  reference: { size: 48, line: 64 },
  translation: { size: 44, line: 58, gapAbove: 8 },
  mark: { width: 54, height: 56, gapAbove: 60 },
} as const;

export interface VerseType {
  size: number;
  line: number;
}

/** Longer passages step down so 400 characters still fit above the reference. */
export function verseType(textLength: number): VerseType {
  if (textLength > 200) return { size: 58, line: 92 };
  if (textLength > 120) return { size: 66, line: 106 };
  if (textLength > 60) return { size: 78, line: 124 };
  return { size: 92, line: 140 };
}

/** Where each part sits. The reference block hangs from the bottom edge; the verse is centered in what is left. */
export function placeShareCard({ verseHeight, hasReference, hasTranslation }: {
  verseHeight: number;
  hasReference: boolean;
  hasTranslation: boolean;
}) {
  const c = SHARE_CARD;
  const markY = c.height - c.insetBottom - c.mark.height;
  const translationY = markY - c.mark.gapAbove - (hasTranslation ? c.translation.line : 0);
  const referenceY = translationY
    - (hasTranslation ? c.translation.gapAbove : 0)
    - (hasReference ? c.reference.line : 0);
  const dividerY = referenceY - c.dividerGap - c.dividerHeight;
  const verseBottom = dividerY - c.dividerGap;
  const verseY = Math.max(c.insetTop, c.insetTop + (verseBottom - c.insetTop - verseHeight) / 2);
  return { verseY, dividerY, referenceY, translationY, markY };
}

/** The largest 9:16 card that fits the space between the header and the controls. */
export function fitShareCard(width: number, height: number): { width: number; height: number } {
  const maxHeight = 560;
  const cardHeight = Math.max(0, Math.min(height, maxHeight, (width * SHARE_CARD.height) / SHARE_CARD.width));
  return { width: (cardHeight * SHARE_CARD.width) / SHARE_CARD.height, height: cardHeight };
}
