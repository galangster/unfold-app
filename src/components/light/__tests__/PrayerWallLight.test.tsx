import renderer, { act } from 'react-test-renderer';
import { wallLayout } from '@/lib/prayer-wall';
import type { WallLight } from '../PrayerWallLight';

let mockDrawn: Record<string, number[]> = {};
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: 'View' },
  Easing: { bezier: () => (t: number) => t, linear: (t: number) => t, inOut: (e: unknown) => e, out: (e: unknown) => e, in: (e: unknown) => e, sin: (t: number) => t, cubic: (t: number) => t, quad: (t: number) => t },
  interpolate: (at: number, [a, b]: number[], [c, d]: number[]) => c + (d - c) * Math.min(1, Math.max(0, (at - a) / (b - a))),
  useAnimatedStyle: (style: () => object) => style(),
  useDerivedValue: (read: () => unknown) => ({ value: read() }),
}));
jest.mock('../LightField', () => ({
  LightField: ({ uniforms }: { uniforms: { value: Record<string, number[]> } }) => {
    mockDrawn = uniforms.value;
    return null;
  },
}));
jest.mock('../prayer-wall-shader', () => ({ prayerWallEffect: () => null }));
const { PrayerWallLight } = jest.requireActual<typeof import('../PrayerWallLight')>('../PrayerWallLight');

const page = (sides: { left: number; right: number }) => wallLayout({ width: 466, height: 678, sides, top: 64, lineHeight: 20, gutter: 20 });
const draw = (sides: { left: number; right: number }, current: number, near: number) => {
  const value = <T,>(of: T) => ({ value: of });
  const light = {
    lamps: value([1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1]), scroll: value(0), told: value(1), current: value(current), near: value(near), before: value(current),
    turned: value(1), raised: value(0), kindled: value(1), answered: value(0), hold: value(0), shown: value(1),
  } as unknown as WallLight;
  act(() => { renderer.create(<PrayerWallLight layout={page(sides)} light={light} seconds={{ value: 0 } as WallLight['near']} cells={3} />); });
  return mockDrawn;
};

it('draws each lamp where its words stand, beside the menu on a closed iPhone Duo', () => {
  const layout = page({ left: 0, right: 84 });
  [0, 1, 2].forEach((index) => {
    expect(draw({ left: 0, right: 84 }, index, 0).u_at[0]).toBeCloseTo(layout.left + (index + 0.5) * layout.cell.width);
    // And in the middle of the same room once it is stood before.
    expect(draw({ left: 0, right: 84 }, index, 1).u_at[0]).toBeCloseTo((466 - 84) / 2);
  });
});

it('lets the light go out before the menu, and nowhere else at the sides', () => {
  expect(draw({ left: 0, right: 84 }, 0, 1).u_side[3]).toBe(466 - 84);
  const [out, whole, goes, gone] = draw({ left: 0, right: 0 }, 0, 1).u_side;
  expect([out < 0, whole < 0, goes > 466, gone > 466]).toEqual([true, true, true, true]);
});
