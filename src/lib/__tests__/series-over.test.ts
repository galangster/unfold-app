import { mmkvStorage } from '../mmkv-storage';
import { FIRST_DAYS_KEY, writeFirstDays } from '../first-days-record';
import { isSeriesOver } from '../series-over';
import type { Devotional } from '../store';

const series = (read: number) => ({ id: 'reading', totalDays: 2, currentDay: 2, days: [1, 2].map((dayNumber) => ({ dayNumber, isRead: dayNumber <= read })) }) as unknown as Devotional;

afterEach(() => mmkvStorage.removeItem(FIRST_DAYS_KEY));

it('is over once every day was read', () => {
  expect(isSeriesOver(null)).toBe(false);
  expect(isSeriesOver(series(1))).toBe(false);
  expect(isSeriesOver(series(2))).toBe(true);
});

it('isn’t over while the free days that go on from it are written', () => {
  const record = { requestId: 'ask', readingId: 'reading', askedAt: 0, failures: 0 };
  writeFirstDays({ ...record, status: 'writing' });
  expect(isSeriesOver(series(2))).toBe(false);
  writeFirstDays({ ...record, status: 'landed' });
  expect(isSeriesOver(series(2))).toBe(true);
  writeFirstDays({ ...record, status: 'writing', readingId: 'another' });
  expect(isSeriesOver(series(2))).toBe(true);
});
