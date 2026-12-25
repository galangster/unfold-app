import { REVEALS, revealFor } from '@/lib/reveal-variant';

describe('revealFor', () => {
  it.each(['first', 'second'])('shows every way of opening %s before any comes back, and never one twice running', (id) => {
    const all = Object.keys(REVEALS);
    expect(all).toHaveLength(6);
    expect(Array.from({ length: all.length }, (_, i) => revealFor(id, i + 1)).sort()).toEqual([...all].sort());
    for (let day = 1; day < 40; day += 1) expect(revealFor(id, day)).not.toBe(revealFor(id, day + 1));
  });

  it('is the same each time a day is opened, and does not mind a day that makes no sense', () => {
    expect(revealFor('first', 5)).toBe(revealFor('first', 5));
    expect(revealFor('first', -3)).toBe(revealFor('first', 1));
  });
});
