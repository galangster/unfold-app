import { SHARE_CARD, fitShareCard, placeShareCard, referenceType, verseType } from '../share-card-layout';

const both = { hasReference: true, hasTranslation: true };

describe('share card layout', () => {
  it('steps the verse down as it gets longer', () => {
    const sizes = [40, 100, 160, 260, 400].map((length) => verseType(length).size);
    expect(sizes).toEqual([...sizes].sort((a, b) => b - a));
    expect(new Set(sizes).size).toBe(5);
  });

  it('keeps every part in order and inside the image', () => {
    const at = placeShareCard({ verseHeight: 420, ...both });
    expect(at.verseY).toBeGreaterThanOrEqual(SHARE_CARD.insetTop);
    expect(at.verseY + 420).toBeLessThan(at.ruleY);
    expect(at.ruleY).toBeLessThan(at.referenceY);
    expect(at.referenceY + SHARE_CARD.reference.line).toBeLessThanOrEqual(at.translationY);
    expect(at.translationY + SHARE_CARD.translation.line).toBe(SHARE_CARD.height - SHARE_CARD.insetBottom);
    expect(at.markX + SHARE_CARD.mark.width).toBe(SHARE_CARD.width - SHARE_CARD.insetX);
  });

  it('has room for the longest passage above the reference', () => {
    // 400 characters set at this width run to 13 lines at most.
    const verseHeight = 13 * verseType(400).line;
    const at = placeShareCard({ verseHeight, ...both });
    expect(at.verseY + verseHeight).toBeLessThan(at.ruleY);
  });

  it('stands the verse on its reference, however short it is', () => {
    const short = placeShareCard({ verseHeight: 100, ...both });
    const long = placeShareCard({ verseHeight: 900, ...both });
    expect(short.verseY + 100).toBe(long.verseY + 900);
    expect(placeShareCard({ verseHeight: 100, hasReference: true, hasTranslation: false }).referenceY + SHARE_CARD.reference.line)
      .toBe(SHARE_CARD.height - SHARE_CARD.insetBottom);
  });

  it.each([[345, 530], [334, 420], [300, 900], [800, 300]])('fits a 9:16 card in %i by %i', (width, height) => {
    const card = fitShareCard(width, height);
    expect(card.width).toBeLessThanOrEqual(width);
    expect(card.height).toBeLessThanOrEqual(height);
    expect(card.width / card.height).toBeCloseTo(9 / 16);
  });

  it('grows on an iPad, up to a limit', () => {
    expect(fitShareCard(1210, 700).height).toBe(700);
    expect(fitShareCard(1376, 1200).height).toBe(760);
  });

  it('has no size before the space is measured', () => {
    expect(fitShareCard(0, 0)).toEqual({ width: 0, height: 0 });
  });

  it('keeps a long list of verses on one line', () => {
    const room = SHARE_CARD.width - SHARE_CARD.insetX * 2 - SHARE_CARD.mark.width - SHARE_CARD.rule.gapBelow;
    // Inter Medium sets this kind of text at under half its size per letter.
    const width = (reference: string) => reference.length * referenceType(reference.length).size * 0.47;
    expect(referenceType('Psalm 23:1'.length).size).toBe(SHARE_CARD.reference.size);
    expect(width('1 Thessalonians 5:1-3, 5-8, 11, 14-18')).toBeLessThan(room);
    expect(width('1 Thessalonians 5:1-3, 5-8, 11, 14-18, 23-28')).toBeLessThan(room);
  });
});
