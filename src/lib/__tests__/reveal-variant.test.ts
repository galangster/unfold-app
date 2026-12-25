import { MORNINGS, morningFor } from '@/lib/reveal-variant';

describe('morningFor', () => {
  it.each(['first', 'second'])('shows every curtain of %s before any comes back, and never one twice running', (id) => {
    const all = Object.keys(MORNINGS);
    expect(Array.from({ length: all.length }, (_, i) => morningFor(id, i + 1)).sort()).toEqual([...all].sort());
    for (let day = 1; day < 40; day += 1) expect(morningFor(id, day)).not.toBe(morningFor(id, day + 1));
  });

  it('is the same each time a day is opened, and does not mind a day that makes no sense', () => {
    expect(morningFor('first', 5)).toBe(morningFor('first', 5));
    expect(morningFor('first', -3)).toBe(morningFor('first', 1));
  });
});
