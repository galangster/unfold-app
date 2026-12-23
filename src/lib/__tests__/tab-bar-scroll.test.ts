import { nextTabBarHidden } from '@/lib/tab-bar-scroll';

const at = (hidden: boolean, previousY: number, offsetY: number) =>
  nextTabBarHidden({ hidden, previousY, offsetY, viewportHeight: 600, contentHeight: 2000 });

it('hides while reading on and returns when scrolling back', () => {
  expect(at(false, 100, 120)).toBe(true);
  expect(at(true, 400, 380)).toBe(false);
});

it('keeps its state through small moves', () => {
  expect(at(true, 400, 397)).toBe(true);
  expect(at(false, 400, 403)).toBe(false);
});

it('is always there at the top and at the end', () => {
  expect(at(true, 40, 6)).toBe(false);
  expect(at(true, 1300, 1395)).toBe(false);
});
