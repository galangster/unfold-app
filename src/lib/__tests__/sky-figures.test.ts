import { referenceToRoute } from '../bible-constants';
import { isPictureWhole, planSky, skyGeometry, SKY_FIGURES, skyFigureFor } from '../sky-figures';

describe('the picture a series draws', () => {
  it.each(SKY_FIGURES.map((figure) => [figure.key, figure] as const))('has one star for each day of any series: %s', (_, figure) => {
    for (const days of [1, 2, 3, 5, 7, 10, 14, 21, 30, 90]) {
      const plan = planSky(figure, days);
      expect(plan.stars).toHaveLength(days);
      plan.stars.forEach(({ x, y }) => {
        expect(x >= 0 && x <= 100 && y >= 0 && y <= 70).toBe(true);
      });
      // Every star after the first joins one that is already lit.
      for (let day = 1; day < days; day += 1) {
        expect(plan.lines.some((line) => line.to === day)).toBe(true);
      }
    }
  });

  it('never moves a star once the series has begun', () => {
    expect(planSky(skyFigureFor('a-series'), 14)).toEqual(planSky(skyFigureFor('a-series'), 14));
  });

  it('gives different series different pictures', () => {
    const seen = new Set(Array.from({ length: 60 }, (_, i) => skyFigureFor(`series-${i}`).key));
    expect(seen.size).toBeGreaterThan(8);
  });
});

it('keeps a day’s star in the same place on Today and in the finish', () => {
  const today = skyGeometry(390, 400).place({ x: 30, y: 20 });
  const finish = skyGeometry(390, 400, 60).place({ x: 30, y: 20 });
  expect(finish.x).toBeCloseTo(today.x);
  expect(finish.y).toBeCloseTo(today.y + 60);
});

it('calls the picture whole only when every day of the series was read', () => {
  expect(isPictureWhole(3, [3, 1, 2])).toBe(true);
  expect(isPictureWhole(3, [1, 3])).toBe(false);
  expect(isPictureWhole(3)).toBe(false);
  expect(isPictureWhole(0, [])).toBe(false);
});

it.each(SKY_FIGURES.map((figure) => [figure.key, figure.reference]))('opens in the Bible: %s, %s', (_key, reference) => {
  expect(referenceToRoute(reference)?.verse).toBeGreaterThan(0);
});
