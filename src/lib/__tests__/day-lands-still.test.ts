import { LANDS, answersTouch } from '@/lib/day-lands';
import { draw } from './fixtures/land-drawing';

jest.mock('@/lib/bug-logger', () => ({ logBugError: jest.fn() }));
jest.mock('@shopify/react-native-skia', () => ({ Skia: {} }));

it.each(LANDS.filter(answersTouch))('where nothing may move, a finger on %s lights only what is already drawn', (name) => {
  const page = { width: 393, height: 358 };
  const [before, after] = [1, 0.12].map((gone) => draw(name, page, 1, 1, [200, 200, gone], 1).pixels);
  let drawn = 0;
  for (let i = 0; i < before.length; i += 4) if (before[i] === 0 && after[i] > 40) drawn += 1;
  expect(drawn).toBe(0);
});

// A phone may draw nothing at all for a power of a number under zero, which is one whole side of these.
it.each(['ladder', 'pillar', 'wings', 'sea', 'hills', 'bow', 'cup', 'spring'] as const)('%s is as bright on the left as on the right', (name) => {
  const { pixels, wide, tall } = draw(name, { width: 393, height: 358 }, 1, 1);
  const sides = [0, 0];
  for (let y = 0; y < tall; y += 1) for (let x = 0; x < wide; x += 1) sides[x * 2 < wide ? 0 : 1] += pixels[(y * wide + x) * 4];
  expect(sides[0] / sides[1]).toBeGreaterThan(0.75);
  expect(sides[0] / sides[1]).toBeLessThan(1.33);
});
