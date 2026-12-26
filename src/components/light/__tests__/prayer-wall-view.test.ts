import { Lamps } from '@/constants/light';
import { NEAR_SILL, nearSill, NICHE, passesWords, wallLayout } from '@/lib/prayer-wall';
import type { WallLight } from '../PrayerWallLight';
import { wallStays, wallView, wordsView } from '../prayer-wall-view';

jest.mock('react-native-reanimated', () => ({
  Easing: new Proxy({}, { get: () => () => 0 }),
  interpolate: (at: number, [a, b]: number[], [from, to]: number[]) => from + Math.min(1, Math.max(0, (at - a) / (b - a))) * (to - from),
}));

const page = (width: number, height: number, right = 0) => wallLayout({ width, height, sides: { left: 0, right }, top: 98, lineHeight: 20, gutter: 24 });
const light = (told: Partial<Record<keyof WallLight, number>>) => Object.fromEntries(
  Object.entries({ scroll: 0, current: 0, near: 0, before: 0, turned: 1, raised: 0, ...told }).map(([name, value]) => [name, { value }]),
) as unknown as WallLight;

describe.each([['a phone', page(402, 874)], ['a closed iPhone Duo', page(466, 678, 84)], ['an open one', page(951, 669)]] as const)('the names on %s', (_, layout) => {
  const { columns, cell, scale, left, top, width } = layout;

  it.each([0, 0.1, 0.35, 0.7, 1])('stay under their lamps when one is %s of the way near', (near) => {
    for (const current of [0, columns + 1, columns * 2]) {
      const now = light({ near, current, before: current, scroll: 37, raised: near / 2 });
      const wall = wallView(layout, now);
      const words = wordsView(layout, now);
      for (const index of [0, 1, columns, columns * 3 - 1]) {
        const [column, row] = [index % columns, Math.floor(index / columns)];
        // The sill of its niche, as the drawing places it, and as the words are placed.
        const sill = [
          ((column - (columns - 1) / 2) * NICHE.width - wall.eyeX) * wall.zoom + wall.x,
          ((row * cell.height) / scale + NICHE.sill - wall.eyeY) * wall.zoom + wall.y,
        ];
        const hangs = [
          width / 2 + (left + (column + 0.5) * cell.width - width / 2) * words.grown + words.x,
          top + (row * cell.height + NICHE.sill * scale) * words.grown + words.y,
        ];
        expect(hangs[0]).toBeCloseTo(sill[0], 6);
        expect(hangs[1]).toBeCloseTo(sill[1], 6);
      }
    }
  });

  it('lie where the page is scrolled to while the whole wall is in view', () => {
    const { grown, x, y } = wordsView(layout, light({ scroll: 120, current: 4, before: 4 }));
    expect(grown).toBeCloseTo(1, 9);
    expect(x).toBeCloseTo(0, 6);
    expect(y).toBeCloseTo(-120, 6);
  });
});

/** How near the lamp is this long after the touch: `Ease.glide`, worked out. */
const nearAfter = (ms: number) => {
  const curve = (a: number, b: number, t: number) => 3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t * t * b + t ** 3;
  let [low, high] = [0, 1];
  for (let i = 0; i < 40; i += 1) {
    const t = (low + high) / 2;
    if (curve(0.65, 0.35, t) < ms / Lamps.nears.duration) low = t;
    else high = t;
  }
  return curve(0, 1, low);
};

it('are there with the whole wall, and gone when the words of the prayer come', () => {
  expect(wallStays(light({}))).toBe(1);
  expect(wallStays(light({ near: nearAfter(Lamps.words) }))).toBe(0);
});

it.each([['a phone', page(402, 874)], ['a closed iPhone Duo', page(466, 678, 84)], ['an open one', page(951, 669)]] as const)('a lamp has gone by when its words come on %s', (_, layout) => {
  for (let row = 0; layout.top + row * layout.cell.height + NICHE.sill * layout.scale < layout.height; row += 1) {
    const current = row * layout.columns;
    const near = nearAfter(passesWords(current, 0, layout, 0) ? Lamps.passes : Lamps.words);
    const { y, zoom } = wallView(layout, light({ near, current, before: current }));
    // The words begin 16 points under where the sill comes to rest on a low page, and 32 on others.
    expect(y + NEAR_SILL * zoom).toBeLessThan(nearSill(layout, 0) + (layout.low ? 16 : 32));
  }
});
