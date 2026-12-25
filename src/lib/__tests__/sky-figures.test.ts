import { referenceToRoute } from '../bible-constants';
import { GREW, isPictureWhole, planSky, readStrokes, SKY_HEIGHT, skyGeometry, SKY_FIGURES, skyFigureFor, touchSky, wideSkyHeight } from '../sky-figures';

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

describe('the stars under a finger', () => {
  const same = (at: { x: number; y: number }) => at;
  const mountain = SKY_FIGURES.find(({ key }) => key === 'mountain')!;
  const twice = ({ x, y }: { x: number; y: number }) => ({ x: x * 2, y: y * 2 });

  it('holds a star by the lines between the stars that are out', () => {
    const { stars, threads } = touchSky(mountain, [true, true, false], false, twice);
    expect(stars).toEqual(planSky(mountain, 3).stars.map(twice));
    expect(threads[0]).toEqual([stars[1]]);
    expect(threads[1]).toEqual([stars[0]]);
  });

  it('holds it by the lines of the picture once that is whole, also a star in the middle of one', () => {
    for (const days of [3, 7, 40]) {
      const { stars, threads } = touchSky(mountain, Array.from({ length: days }, () => true), true, same);
      const corners = mountain.points.map(([x, y]) => `${x} ${y}`);
      threads.forEach((ends, day) => {
        expect(ends.length).toBeGreaterThan(0);
        ends.forEach((end) => {
          expect(corners).toContain(`${end.x} ${end.y}`);
          expect(end).not.toEqual(stars[day]);
        });
      });
    }
  });
});

describe('hundreds of pictures', () => {
  const uuid = (i: number) => `${(i * 2654435761 % 4294967296).toString(16).padStart(8, '0')}-4a1c-4e0b-9d1f-${i.toString(16).padStart(12, '0')}`;
  const drawnBy = (begun?: string) => new Set(Array.from({ length: 6000 }, (_, i) => skyFigureFor(uuid(i), begun).key));

  it('are all different, and a series can draw any of them', () => {
    expect(SKY_FIGURES.length).toBeGreaterThan(200);
    for (const of of ['key', 'name'] as const) expect(new Set(SKY_FIGURES.map((figure) => figure[of])).size).toBe(SKY_FIGURES.length);
    expect(new Set(SKY_FIGURES.map((figure) => JSON.stringify(figure.points))).size).toBe(SKY_FIGURES.length);
    expect(drawnBy().size).toBe(SKY_FIGURES.length);
  });

  it('leave a series that had already begun the picture it was drawing', () => {
    const before = new Date(GREW - 1).toISOString();
    expect([...drawnBy(before)].sort()).toEqual(SKY_FIGURES.slice(0, 15).map(({ key }) => key).sort());
    // What the app answered before there were more.
    expect(['a-series', 'series-1', 'dev-1'].map((id) => skyFigureFor(id, before).key)).toEqual(['jar', 'door', 'lamp']);
    expect(skyFigureFor('a-series', new Date(GREW).toISOString())).toBe(skyFigureFor('a-series'));
  });

  it.each(SKY_FIGURES.map((figure) => [figure.key, figure] as const))('can be made out, star by star: %s', (_key, { points, lines }) => {
    expect(points.length).toBeGreaterThanOrEqual(7);
    points.forEach(([x, y], i) => points.slice(0, i).forEach(([a, b]) => expect(Math.hypot(x - a, y - b)).toBeGreaterThanOrEqual(6.9)));
    lines.forEach(([a, b]) => expect(a !== b && points[a] !== undefined && points[b] !== undefined).toBe(true));
  });

  it('gives every day a star of its own, however long the series is', () => {
    for (const figure of SKY_FIGURES) for (const days of [7, 14, 21, 30, 31, 40, 60]) {
      const { stars } = planSky(figure, days);
      let near = Infinity;
      stars.forEach((star, i) => stars.slice(0, i).forEach((other) => { near = Math.min(near, Math.hypot(star.x - other.x, star.y - other.y)); }));
      expect([figure.key, days, near >= (days > 31 ? 0.5 : 1.5)]).toEqual([figure.key, days, true]);
    }
  });

  it('reads strokes: a point two of them share is one star, and the right half answers the left', () => {
    expect(readStrokes('10,0 20,10 / 20,10 30,0 / 20,10 10,0')).toEqual({ points: [[10, 0], [20, 10], [30, 0]], lines: [[0, 1], [1, 2]] });
    expect(readStrokes('50,0 20,10', true)).toEqual({ points: [[50, 0], [20, 10], [80, 10]], lines: [[0, 1], [0, 2]] });
  });
});

it('keeps a day’s star in the same place on Today and in the finish', () => {
  const today = skyGeometry(390, 400).place({ x: 30, y: 20 });
  const finish = skyGeometry(390, 400, 60).place({ x: 30, y: 20 });
  expect(finish.x).toBeCloseTo(today.x);
  expect(finish.y).toBeCloseTo(today.y + 60);
});

it.each([[803, 640], [1024, 724], [1040, 700], [1040, 790], [1040, 990], [834, 1166]])('never draws the figure smaller in a wider sky (%i in %i)', (width, windowHeight) => {
  const height = wideSkyHeight(width, windowHeight);
  expect(height).toBeGreaterThan(SKY_HEIGHT);
  expect(height).toBeLessThanOrEqual(440);
  // A pixel of rounding is no change.
  expect(skyGeometry(width, height).scale).toBeGreaterThanOrEqual(skyGeometry(600, SKY_HEIGHT).scale - 0.01);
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
