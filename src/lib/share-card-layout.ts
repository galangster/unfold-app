/**
 * One set of measurements for the shared verse card, in pixels of the image a
 * reader sends. The preview draws the same picture scaled down, so what they
 * see is what arrives.
 *
 * The light fills the top and the words stand at the foot of it, clear of the
 * bars that Instagram and WhatsApp lay over a story.
 */
export const SHARE_CARD = {
  width: 1080,
  height: 1920,
  insetX: 104,
  insetTop: 250,
  insetBottom: 220,
  rule: { height: 3, gapAbove: 68, gapBelow: 52 },
  reference: { size: 46, line: 62 },
  translation: { size: 40, line: 54, gapAbove: 4 },
  mark: { width: 62, height: 64 },
} as const;

export interface VerseType {
  size: number;
  line: number;
}

/** Longer passages step down so 400 characters still fit above the reference. */
export function verseType(textLength: number): VerseType {
  if (textLength > 300) return { size: 56, line: 84 };
  if (textLength > 200) return { size: 64, line: 94 };
  if (textLength > 120) return { size: 80, line: 112 };
  if (textLength > 60) return { size: 98, line: 130 };
  return { size: 124, line: 152 };
}

/** One line for every reference: a list of verses is set smaller instead of wrapping onto the translation. */
export function referenceType(textLength: number): VerseType {
  const { size, line } = SHARE_CARD.reference;
  return { size: Math.max(34, Math.min(size, Math.floor((size * 32) / textLength))), line };
}

/** Where each part sits. Everything stands on the bottom edge, the verse on its reference. */
export function placeShareCard({ verseHeight, hasReference, hasTranslation }: {
  verseHeight: number;
  hasReference: boolean;
  hasTranslation: boolean;
}) {
  const c = SHARE_CARD;
  const foot = c.height - c.insetBottom;
  const translationY = foot - (hasTranslation ? c.translation.line : 0);
  const referenceY = translationY
    - (hasTranslation ? c.translation.gapAbove : 0)
    - (hasReference ? c.reference.line : 0);
  const captionHeight = foot - referenceY;
  // The mark closes the line the reference opens.
  const markY = foot - Math.max(captionHeight, c.mark.height) / 2 - c.mark.height / 2;
  const ruleY = Math.min(referenceY, markY) - c.rule.gapBelow - c.rule.height;
  const verseY = Math.max(c.insetTop, ruleY - c.rule.gapAbove - verseHeight);
  return { verseY, ruleY, referenceY, translationY, markY, markX: c.width - c.insetX - c.mark.width };
}

/** Where a card's light stands and what it is made of. */
export interface CardLight {
  /** From the left, in shares of the width. */
  x: number;
  /** From the top edge down to where the verse begins, in shares of that open space. */
  y: number;
  /** How wide the air around it reaches, in shares of the width. */
  reach: number;
  /** Below 1 the light lies flat, as over a horizon. */
  rise: number;
  strength: number;
  heart: string;
  body: string;
  air: string;
}

/** Light thins like this from its middle to its edge: no point at the center, no rim at the end. */
export const SKY_FALLOFF = Array.from({ length: 13 }, (_, i) => {
  const at = i / 12;
  return { at, share: (Math.exp(-4.2 * at * at) - Math.exp(-4.2)) / (1 - Math.exp(-4.2)) };
});

/** The open space a short verse leaves above itself. Less than this, and the light gives way to the words. */
const OPEN_SKY = 780;

/** The light in three layers, widest first: the air it fills, its body, and its bright heart. */
export function lightLayers(light: CardLight, verseY: number) {
  const { width } = SHARE_CARD;
  const room = Math.min(1, verseY / OPEN_SKY);
  const x = light.x * width;
  const y = light.y * verseY;
  const layer = (color: string, reach: number, strength: number) => ({
    color,
    x,
    y,
    radius: light.reach * width * reach * (0.6 + 0.4 * room),
    strength: strength * light.strength,
  });
  return [
    layer(light.air, 1.25, 1),
    layer(light.body, 0.8, 0.62 * room),
    layer(light.heart, 0.4, 0.85 * room * room * room),
  ];
}

/** The largest 9:16 card that fits the space between the header and the controls. */
export function fitShareCard(width: number, height: number): { width: number; height: number } {
  const maxHeight = 620;
  const cardHeight = Math.max(0, Math.min(height, maxHeight, (width * SHARE_CARD.height) / SHARE_CARD.width));
  return { width: (cardHeight * SHARE_CARD.width) / SHARE_CARD.height, height: cardHeight };
}
