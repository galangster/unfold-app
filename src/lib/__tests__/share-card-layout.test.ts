import { SHARE_CARD, fitShareCard, placeShareCard, verseType } from '../share-card-layout';

const both = { hasReference: true, hasTranslation: true };

describe('share card layout', () => {
  it('steps the verse down as it gets longer', () => {
    const sizes = [40, 100, 160, 400].map((length) => verseType(length).size);
    expect(sizes).toEqual([...sizes].sort((a, b) => b - a));
    expect(new Set(sizes).size).toBe(4);
  });

  it('keeps every part in order and inside the image', () => {
    const at = placeShareCard({ verseHeight: 420, ...both });
    expect(at.verseY).toBeGreaterThanOrEqual(SHARE_CARD.insetTop);
    expect(at.verseY + 420).toBeLessThan(at.dividerY);
    expect(at.dividerY).toBeLessThan(at.referenceY);
    expect(at.referenceY + SHARE_CARD.reference.line).toBeLessThanOrEqual(at.translationY);
    expect(at.translationY + SHARE_CARD.translation.line).toBeLessThan(at.markY);
    expect(at.markY + SHARE_CARD.mark.height).toBe(SHARE_CARD.height - SHARE_CARD.insetBottom);
  });

  it('has room for the longest passage above the reference', () => {
    // 400 characters set at this width run to 13 lines at most.
    const verseHeight = 13 * verseType(400).line;
    const at = placeShareCard({ verseHeight, ...both });
    expect(at.verseY + verseHeight).toBeLessThan(at.dividerY);
  });

  it('closes the gap when there is no translation', () => {
    const at = placeShareCard({ verseHeight: 100, hasReference: true, hasTranslation: false });
    expect(at.markY - (at.referenceY + SHARE_CARD.reference.line)).toBe(SHARE_CARD.mark.gapAbove);
  });

  it.each([[345, 530], [334, 420], [300, 900], [800, 300]])('fits a 9:16 card in %i by %i', (width, height) => {
    const card = fitShareCard(width, height);
    expect(card.width).toBeLessThanOrEqual(width);
    expect(card.height).toBeLessThanOrEqual(height);
    expect(card.width / card.height).toBeCloseTo(9 / 16);
  });

  it('has no size before the space is measured', () => {
    expect(fitShareCard(0, 0)).toEqual({ width: 0, height: 0 });
  });
});
