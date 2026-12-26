import { LANDS, answersTouch } from '@/lib/day-lands';
import { draw } from './fixtures/land-drawing';

jest.mock('@/lib/bug-logger', () => ({ logBugError: jest.fn() }));
jest.mock('@shopify/react-native-skia', () => ({ Skia: {} }));

describe.each(LANDS.filter(answersTouch))('a finger on %s', (name) => {
  const page = { width: 393, height: 358 };
  const seen = (touch?: readonly number[], hush?: number) => {
    const { pixels } = draw(name, page, 1, 0.5, touch, hush);
    let light = 0;
    for (let i = 0; i < pixels.length; i += 4) light += pixels[i];
    return { pixels, light };
  };
  // In the sky, and on the ground or the water.
  it.each([[200, 300], [250, 385]])('at %i, %i lights the lines and leaves them as they were, also where nothing may move', (x, y) => {
    const before = seen([x, y, 1]);
    for (const hush of [0, 1]) {
      expect(seen([x, y, 0.25], hush).light).toBeGreaterThan(before.light * 1.004);
      expect(Buffer.compare(Buffer.from(seen([x, y, 0], hush).pixels), Buffer.from(before.pixels))).toBe(0);
    }
  });
});
