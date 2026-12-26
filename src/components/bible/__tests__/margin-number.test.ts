import { READING_MARGINS } from '@/lib/reading-margins';
import { fitsMargin, NUMBER_GAP, numberWidth, threadPlace } from '../margin-number';

const HALF_THREAD = 1;

it.each(Object.entries(READING_MARGINS).flatMap(([name, { side }]) => [2, 22, 119].map((verse) => [name, verse, side] as const)))(
  'keeps the thread of light off the numbers and the words: %s margin, verse %s', (_name, verse, side) => {
    if (!fitsMargin({ side, verse, fontSize: 20, fontScale: 1 })) return;
    const at = threadPlace({ side, verse, fontSize: 20, fontScale: 1 });
    const numberEnds = side - NUMBER_GAP;
    const numberBegins = numberEnds - numberWidth(verse, 20, 1);
    expect(at - HALF_THREAD).toBeGreaterThanOrEqual(0);
    expect(at + HALF_THREAD).toBeLessThan(side);
    expect(at + HALF_THREAD < numberBegins || at - HALF_THREAD > numberEnds).toBe(true);
  },
);

it('stands in the middle of a margin that has the room', () => {
  expect(threadPlace({ side: 48, verse: 9, fontSize: 20, fontScale: 1 })).toBe(24);
});

it('leaves a number in its line when large text gives it no room in the margin', () => {
  expect(fitsMargin({ side: 32, verse: 22, fontSize: 20, fontScale: 1 })).toBe(true);
  expect(fitsMargin({ side: 32, verse: 119, fontSize: 28, fontScale: 1.5 })).toBe(false);
});
