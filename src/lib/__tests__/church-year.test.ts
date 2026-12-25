import VERSES from '@/constants/year-verses.json';
import { readYearChoice, type YearChoice } from '../church-year-choice';
import { dateName, dayNumber, dayOfDate, DAYS_IN_RING, easternEaster, nextEaster, slotOf, westernEaster, yearDay, yearRing } from '../church-year';
import { referenceToRoute } from '../bible-constants';

const WEST: YearChoice = { keep: 'every', easter: 'western' };
const EAST: YearChoice = { keep: 'every', easter: 'eastern' };
const named = (choice: YearChoice, year: number, month: number, day: number) => yearDay(dayNumber(year, month, day), choice).name;

describe('the church year', () => {
  it.each([
    [2024, 'March 31', 'May 5'], [2025, 'April 20', 'April 20'], [2026, 'April 5', 'April 12'], [2027, 'March 28', 'May 2'],
    [2028, 'April 16', 'April 16'], [2029, 'April 1', 'April 8'], [2030, 'April 21', 'April 28'], [2038, 'April 25', 'April 25'],
  ])('finds both Easters of %i', (year, western, eastern) => {
    expect(dateName(westernEaster(year))).toBe(western);
    expect(dateName(easternEaster(year))).toBe(eastern);
  });

  it('keeps the days of 2027 as the Western churches do', () => {
    expect([
      named(WEST, 2027, 1, 5), named(WEST, 2027, 1, 6), named(WEST, 2027, 1, 7), named(WEST, 2027, 2, 9), named(WEST, 2027, 2, 10), named(WEST, 2027, 2, 11),
      named(WEST, 2027, 2, 14), named(WEST, 2027, 2, 15), named(WEST, 2027, 3, 14), named(WEST, 2027, 3, 20), named(WEST, 2027, 3, 21), named(WEST, 2027, 3, 24), named(WEST, 2027, 3, 25),
      named(WEST, 2027, 3, 26), named(WEST, 2027, 3, 27), named(WEST, 2027, 3, 28), named(WEST, 2027, 3, 29), named(WEST, 2027, 5, 6), named(WEST, 2027, 5, 16), named(WEST, 2027, 5, 17),
      named(WEST, 2027, 11, 27), named(WEST, 2027, 11, 28), named(WEST, 2027, 11, 29), named(WEST, 2027, 12, 19), named(WEST, 2027, 12, 24), named(WEST, 2027, 12, 25), named(WEST, 2027, 12, 26),
    ]).toEqual([
      'The twelfth day of Christmas', 'Epiphany', 'Ordinary time', 'Ordinary time', 'Ash Wednesday', 'Day 2 of Lent',
      'First Sunday in Lent', 'Day 5 of Lent', 'Fifth Sunday in Lent', 'Day 34 of Lent', 'Palm Sunday', 'Wednesday of Holy Week', 'Maundy Thursday',
      'Good Friday', 'Holy Saturday', 'Easter Sunday', 'Day 2 of Easter', 'Ascension Day', 'Pentecost', 'Ordinary time',
      'Ordinary time', 'First Sunday of Advent', 'The first week of Advent', 'Fourth Sunday of Advent', 'The fourth week of Advent', 'Christmas Day', 'The second day of Christmas',
    ]);
  });

  it('keeps the days of 2027 as the Orthodox churches do', () => {
    expect([
      named(EAST, 2027, 1, 6), named(EAST, 2027, 3, 14), named(EAST, 2027, 3, 15), named(EAST, 2027, 4, 23), named(EAST, 2027, 4, 24), named(EAST, 2027, 4, 25),
      named(EAST, 2027, 4, 30), named(EAST, 2027, 5, 2), named(EAST, 2027, 6, 10), named(EAST, 2027, 6, 20), named(EAST, 2027, 11, 15), named(EAST, 2027, 12, 24),
    ]).toEqual(['Theophany', 'Ordinary time', 'Clean Monday', 'Day 40 of Lent', 'Lazarus Saturday', 'Palm Sunday', 'Good Friday', 'Pascha', 'Ascension Day', 'Pentecost', 'The Nativity Fast begins', 'The Nativity Fast']);
  });

  it('begins Advent on the fourth Sunday before Christmas, whatever day that falls on', () => {
    for (let year = 2024; year < 2060; year += 1) {
      const christmas = dayNumber(year, 12, 25);
      const first = Array.from({ length: 40 }, (_, back) => christmas - back).find((n) => yearDay(n, WEST).name === 'First Sunday of Advent')!;
      expect(new Date(first * 86_400_000).getUTCDay()).toBe(0);
      expect(christmas - first).toBeGreaterThanOrEqual(22);
      expect(christmas - first).toBeLessThanOrEqual(28);
    }
  });

  it('shows only what someone keeps', () => {
    expect(named({ keep: 'two', easter: 'western' }, 2027, 3, 28)).toBe('Easter Sunday');
    expect(named({ keep: 'two', easter: 'eastern' }, 2027, 5, 2)).toBe('Pascha');
    expect(named({ keep: 'two', easter: 'western' }, 2027, 2, 10)).toBe('Wednesday');
    expect(named({ keep: 'none', easter: 'western' }, 2027, 12, 25)).toBe('Saturday');
  });

  it('holds one Easter, and every slot, whatever day it is', () => {
    for (const choice of [WEST, EAST]) {
      for (let today = dayNumber(2026, 1, 1); today < dayNumber(2034, 1, 1); today += 1) {
        const ring = yearRing(today, choice);
        const great = ring.feasts.filter(({ height }) => height === 1);
        expect(great).toHaveLength(2);
        expect(ring.to - ring.from).toBe(DAYS_IN_RING - 1);
        expect(ring.from).toBeLessThanOrEqual(0);
        expect(ring.feasts.length).toBeLessThanOrEqual(12);
        expect(ring.heights.filter((height) => height > 0 && height <= 1)).toHaveLength(DAYS_IN_RING);
      }
    }
  });

  it('puts the names around it', () => {
    const today = dayNumber(2026, 12, 25);
    expect(yearRing(today, WEST).labels.map(({ name }) => name).sort()).toEqual(['Advent', 'Christmas', 'Easter', 'Lent', 'Pentecost']);
    expect(yearRing(today, { keep: 'two', easter: 'eastern' }).labels.map(({ name }) => name).sort()).toEqual(['Christmas', 'Pascha']);
    expect(yearRing(today, { keep: 'none', easter: 'western' }).labels).toEqual([]);
    // On any day, and never so close that two names touch. Lent or Pentecost goes for some weeks when the ring holds only an end of it.
    for (const easter of ['western', 'eastern'] as const) {
      for (let one = dayNumber(2026, 1, 1); one < dayNumber(2034, 1, 1); one += 1) {
        const ring = yearRing(one, { keep: 'every', easter });
        const slots = ring.labels.map(({ at }) => slotOf(at)).sort((a, b) => a - b);
        const names = ring.labels.map(({ name }) => name);
        expect(names).toEqual(expect.arrayContaining(['Christmas', easter === 'eastern' ? 'Pascha' : 'Easter', 'Advent']));
        slots.forEach((slot, k) => expect((k ? slot - slots[k - 1] : slot + 365 - slots[slots.length - 1])).toBeGreaterThanOrEqual(17));
      }
    }
    expect(yearRing(today, { keep: 'none', easter: 'western' }).feasts).toEqual([]);
  });

  it('does not say the same verse two days running', () => {
    const start = dayNumber(2026, 1, 1);
    for (let n = start; n < start + 800; n += 1) expect(yearDay(n, WEST).reference).not.toBe(yearDay(n + 1, WEST).reference);
  });

  it('has a place in the Bible for every verse', () => {
    const { days, ...pools } = VERSES;
    for (const [reference, text] of [...Object.values(days), ...Object.values(pools).flat()]) {
      expect(referenceToRoute(reference)).not.toBeNull();
      expect(text).toMatch(/^[A-Z].*[.!?]$/);
    }
  });

  it('counts the reader’s own day, and finds the Easter to come', () => {
    expect(dateName(dayOfDate(new Date(2027, 2, 14, 23, 59)))).toBe('March 14');
    expect(dateName(nextEaster(dayNumber(2027, 3, 28), 'western'))).toBe('March 28');
    expect(dateName(nextEaster(dayNumber(2027, 3, 29), 'western'))).toBe('April 16');
    expect(slotOf(-1)).toBe(364);
  });

  it('reads a choice it does not know as the usual one', () => {
    expect(readYearChoice({ keep: 'x', easter: 'eastern' })).toEqual({ keep: 'every', easter: 'eastern' });
    expect(readYearChoice(null)).toEqual(WEST);
  });
});
