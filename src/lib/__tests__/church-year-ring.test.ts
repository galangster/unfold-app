/** Where the ring stands, what the shader is given, and how a finger turns it. */
import { restingDay, ringBetween, thrown, touchedDay, turnedBy } from '@/components/year/ring-turn';
import { DAYS_IN_RING, dayNumber, slotOf, yearRing } from '../church-year';
import { RING_LAMPS, ringLamps, ringPixels, yearLayout, type YearRoom } from '../church-year-ring';

jest.mock('@/lib/mmkv-storage', () => ({ mmkvStorage: { getItem: () => null, setItem: () => undefined, removeItem: () => undefined } }));

const every = yearRing(dayNumber(2026, 12, 25), { keep: 'every', easter: 'western' });
const none = yearRing(dayNumber(2026, 12, 25), { keep: 'none', easter: 'western' });

describe('what the shader is given', () => {
  it('has a light for each great day, in one list of a fixed length', () => {
    for (const easter of ['western', 'eastern'] as const) {
      for (let year = 2024; year < 2050; year += 1) {
        const ring = yearRing(dayNumber(year, 6, 1), { keep: 'every', easter });
        expect(ring.feasts.length).toBeLessThanOrEqual(RING_LAMPS);
        expect(ringLamps(ring)).toHaveLength(RING_LAMPS * 2);
      }
    }
    expect(ringLamps(none)).toEqual(Array.from({ length: RING_LAMPS }, () => [0, -1]).flat());
  });

  it('puts each day in its own column, the first ring over the second', () => {
    const pixels = ringPixels(every, none);
    expect(pixels).toHaveLength(DAYS_IN_RING * 4 * 4);
    const christmas = slotOf(0) * 4;
    expect(pixels[christmas]).toBe(255);
    expect(pixels[DAYS_IN_RING * 4 + christmas]).toBeLessThan(60);
    // The third row is the first one's light, shared out: less at the top of a peak.
    expect(pixels[DAYS_IN_RING * 8 + christmas]).toBeLessThan(255);
    expect(pixels[DAYS_IN_RING * 8 + christmas]).toBeGreaterThan(80);
    expect([3, 7, pixels.length - 1].map((at) => pixels[at])).toEqual([255, 255, 255]);
  });
});

describe('where the ring stands', () => {
  const room = (change: Partial<YearRoom>): YearRoom => ({ left: 0, beside: false, width: 402, height: 874, head: 112, foot: 160, verse: 124, words: 262, choices: 490, ...change });

  it.each([
    ['a phone', {}],
    ['a small phone', { width: 375, height: 667, head: 70, foot: 126, choices: 456 }],
    ['the smallest phone', { width: 320, height: 568, head: 70, foot: 126, choices: 520 }],
    ['a tablet', { width: 1024, height: 1366, head: 90 }],
    ['a tablet on its side', { width: 1180, height: 820, head: 90 }],
  ])('keeps clear of the words on %s', (_name, change) => {
    const given = room(change);
    const { whole, ask, day, choices, names } = yearLayout(given);
    expect(whole.top - whole.length).toBeGreaterThan(given.head);
    expect(whole.top + whole.radius * 2).toBeLessThan(given.height - given.foot - given.verse);
    expect(whole.radius + whole.length + names).toBeLessThan(given.width / 2);
    expect(day.top - day.length).toBeGreaterThanOrEqual(given.head);
    expect(day.top).toBeLessThan(given.height - given.foot);
    expect(ask.top + ask.radius * 2).toBeLessThan(choices);
  });

  it('keeps the ring on the first page of an open folding phone', () => {
    const given = room({ left: 68, width: 388, height: 669, beside: true, choices: 500 });
    const { whole, ask, day, choices, names, middle } = yearLayout(given);
    expect(middle).toBe(262);
    expect(middle + whole.radius + whole.length + names).toBeLessThan(68 + 388);
    expect(whole.top + whole.radius * 2 + whole.length).toBeLessThan(given.height);
    expect(ask).toBe(whole);
    expect(choices).toBe(given.head);
    expect(day.top).toBeLessThan(given.height);
  });

  it('gives the choices the whole page when they need it', () => {
    const { ask, choices } = yearLayout(room({ width: 320, height: 568, head: 60, choices: 510 }));
    expect(ask.top + ask.radius * 2).toBeLessThanOrEqual(0);
    expect(choices).toBe(60);
  });

  it('goes from one place to another without leaving either', () => {
    const { whole, ask, day } = yearLayout(room({}));
    const close = (a: object, b: object) => Object.entries(a).forEach(([key, value]) => expect(value).toBeCloseTo(b[key as keyof typeof b], 5));
    close(ringBetween(whole, ask, day, 0, 0), whole);
    close(ringBetween(whole, ask, day, 0, 1), ask);
    close(ringBetween(whole, ask, day, 1, 0), day);
  });
});

describe('a finger on the ring', () => {
  it('takes the ring with it, all the way round', () => {
    const steps = 400;
    let days = 0;
    for (let k = 1; k <= steps; k += 1) {
      const [was, is] = [((k - 1) / steps) * Math.PI * 2, (k / steps) * Math.PI * 2].map((angle) => [Math.sin(angle) * 110, -Math.cos(angle) * 110]);
      days += turnedBy(is[0], is[1], is[0] - was[0], is[1] - was[1], 110);
    }
    expect(days).toBeCloseTo(-365, 0);
  });

  it('is not whipped round by a thumb across the middle', () => {
    for (const under of [0, 5, 15, 30]) {
      let days = 0;
      for (let x = -52; x <= 60; x += 8) {
        const by = turnedBy(x, under, 8, 0, 110);
        expect(Math.abs(by)).toBeLessThan(7);
        days += by;
      }
      expect(Math.abs(days)).toBeLessThan(95);
    }
    expect(Math.abs(thrown(0, 2, 200, 0, false, 110))).toBeLessThan(30);
  });

  it('carries a throw on in its own direction, and not too far', () => {
    expect(thrown(0, -100, 300, 0, false, 110)).toBeLessThan(0);
    expect(thrown(0, 0, -900, 0, true, 560)).toBeGreaterThan(0);
    expect(thrown(0, -100, 1e6, 0, false, 110)).toBe(-30);
    expect(thrown(0, 0, 0, 0, false, 110)).toBeCloseTo(0);
  });

  it('rests on a day, on a great day close by, and inside the year', () => {
    expect(restingDay(20.4, [0, 12], -40, 324)).toBe(20);
    expect(restingDay(13.6, [0, 12], -40, 324)).toBe(12);
    expect(restingDay(400, [], -40, 324)).toBe(324);
    expect(restingDay(-90, [], -40, 324)).toBe(-40);
  });

  it('finds the day under a tap', () => {
    expect(touchedDay(0, -100, 5, -40, 324)).toBe(5);
    expect(touchedDay(100, 0, 0, -40, 324)).toBe(91);
    // On the far left, the days before the ring began are the ones at its end.
    expect(touchedDay(-100, 0, 0, -40, 324)).toBe(274);
  });
});
