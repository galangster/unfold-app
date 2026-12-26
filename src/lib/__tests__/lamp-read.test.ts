import { renderHook } from '@testing-library/react-native';
import type { SharedValue } from 'react-native-reanimated';

const mockReactions: (() => void)[] = [];
jest.mock('react-native-reanimated', () => ({
  makeMutable: (value: unknown) => ({ value }),
  useAnimatedReaction: (from: () => unknown, to: (told: unknown) => void) => { mockReactions[0] = () => to(from()); },
}));

const { lampRead, useLampRead } = jest.requireActual<typeof import('../lamp-read')>('../lamp-read');
const progress = { value: 0 } as SharedValue<number>;
const readTo = (at: number) => { progress.value = at; mockReactions[0](); };

it('fills with the page in front, and empties as it is left', () => {
  const page = renderHook(({ reading }: { reading: boolean }) => useLampRead(progress, reading), { initialProps: { reading: true } });
  readTo(0.4012);
  expect(lampRead.value).toBeCloseTo(0.4);
  // At the top the ring draws nothing (it begins at 0.002), and yet knows that a page is being read.
  readTo(0);
  expect(lampRead.value).toBeGreaterThan(0);
  expect(lampRead.value).toBeLessThan(0.002);
  readTo(1);
  expect(lampRead.value).toBe(1);
  page.rerender({ reading: false });
  expect(lampRead.value).toBe(0);
  readTo(0.8);
  expect(lampRead.value).toBe(0);
});
