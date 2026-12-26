import { Corner } from '@/constants/radius';
import { Size } from '@/constants/spacing';
import { composerMeasures, COMPOSER_EDGE, COMPOSER_FACE } from '@/lib/companion-composer';

const LINE = 16 * 1.21;

describe('companion message field', () => {
  it('gives the pill and the round buttons in it one center', () => {
    expect(Corner.fieldRound).toBe(Size.field / 2);
    // The line around the field, the tap area's edge, and the face inside it.
    expect(1 + COMPOSER_EDGE + Size.touch / 2).toBe(Corner.fieldRound);
    expect(COMPOSER_FACE).toBeLessThan(Size.touch);
  });

  it('keeps one line inside the pill at every text size up to the point where the pill grows', () => {
    for (const scale of [1, 1.12, 1.35, 1.6]) {
      const { padding, oneLine } = composerMeasures(scale, 874);
      expect(LINE * scale + padding * 2).toBeLessThanOrEqual(oneLine);
      expect(oneLine).toBe(50);
    }
    expect(composerMeasures(3, 874).oneLine).toBeGreaterThan(50);
  });

  it('tells one line from two', () => {
    for (const scale of [1, 1.35, 1.8]) {
      const { padding, wraps } = composerMeasures(scale, 874);
      expect(LINE * scale + padding * 2).toBeLessThan(wraps);
      expect(LINE * scale * 2 + padding * 2).toBeGreaterThan(wraps);
    }
  });

  it('shows fewer lines in a low window', () => {
    expect(composerMeasures(1, 568).tallest).toBeLessThan(composerMeasures(1, 874).tallest);
  });

  it('survives an unknown text size', () => {
    expect(composerMeasures(Number.NaN, 874)).toEqual(composerMeasures(1, 874));
  });
});
