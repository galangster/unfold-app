import { DAY_MINUTES, minutesAcross, skyHeight } from '@/lib/hour-sky';

describe('the hour on the sky', () => {
  it('crosses the line at six and six, and stands highest at noon', () => {
    expect(skyHeight(6 * 60)).toBeCloseTo(0);
    expect(skyHeight(12 * 60)).toBeCloseTo(1);
    expect(skyHeight(18 * 60)).toBeCloseTo(0);
    expect(skyHeight(0)).toBeCloseTo(-1);
  });

  it('lands a drag on a quarter of an hour, inside the day', () => {
    expect(minutesAcross(0.5)).toBe(12 * 60);
    expect(minutesAcross(0.3)).toBe(7 * 60 + 15);
    expect(minutesAcross(-1)).toBe(0);
    expect(minutesAcross(2)).toBe(DAY_MINUTES - 15);
  });
});
