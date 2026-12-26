import type { LandName } from '@/lib/day-lands';
import { GONE, draw } from './fixtures/land-drawing';

jest.mock('@/lib/bug-logger', () => ({ logBugError: jest.fn() }));
jest.mock('@shopify/react-native-skia', () => ({ Skia: {} }));

/** When something in each of these starts over: a ring, a drop, a flake of light, a fish that turns round. */
const STARTS_OVER: [LandName, number][] = [
  ['falls', 1 / 0.055], ['cup', 1 / 0.06], ['steps', 14], ['harp', 12], ['net', Math.PI / 0.065], ['cloud', 1 / 0.16], ['spring', 1 / 0.065], ['fish', 20],
];
it.each(STARTS_OVER)('%s shows no jump where a part of it starts over', (name, seconds) => {
  const [before, after] = [-0.004, 0.004].map((off) => draw(name, { width: 393, height: 358 }, 1, 1, GONE, 0, undefined, seconds + off).pixels);
  let most = 0;
  for (let i = 0; i < before.length; i += 4) most = Math.max(most, Math.abs(before[i] - after[i]));
  expect(most).toBeLessThan(20);
});
