import { findMostRecentlyReadDay, inReadingOrder } from '../compute-devotional-state';
import type { DevotionalDay } from '@/lib/store';

const day = (dayNumber: number, readAt?: string, isRead = true) => ({ dayNumber, readAt, isRead }) as DevotionalDay;

it('ends with the day the reader read last, not the highest one', () => {
  const days = [day(1, '2026-12-01'), day(2, '2026-12-05'), day(3, '2026-12-03'), day(4, undefined, false)];
  expect(inReadingOrder(days).map(({ dayNumber }) => dayNumber)).toEqual([1, 3, 2]);
  expect(findMostRecentlyReadDay(days)?.dayNumber).toBe(2);
  expect(days.map(({ dayNumber }) => dayNumber)).toEqual([1, 2, 3, 4]);
});

it('goes by the day where the times are the same or missing', () => {
  expect(inReadingOrder([day(3), day(1), day(2)]).map(({ dayNumber }) => dayNumber)).toEqual([1, 2, 3]);
  expect(findMostRecentlyReadDay([])).toBeNull();
});
