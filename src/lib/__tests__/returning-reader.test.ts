import { findReturningSeries, returningProgressLabel } from '../returning-reader';
import type { Devotional } from '../store';

jest.mock('../mmkv-storage', () => ({ mmkvStorage: { getItem: () => null, setItem: jest.fn(), removeItem: jest.fn() } }));

const series = (over: Partial<Devotional> = {}, read = 4): Devotional => ({
  id: 'd1',
  title: 'Learning to Wait',
  totalDays: 14,
  currentDay: 5,
  createdAt: '2026-12-01T00:00:00.000Z',
  generationMode: 'progressive',
  userContext: { name: '', aboutMe: '', currentSituation: '', emotionalState: '' },
  days: Array.from({ length: 5 }, (_, i) => ({ dayNumber: i + 1, title: `Day ${i + 1}`, isRead: i < read })),
  ...over,
}) as unknown as Devotional;

it('finds the live series the server is writing, with the days read', () => {
  const older = series({ id: 'd0', createdAt: '2026-10-01T00:00:00.000Z' });
  expect(findReturningSeries([older, series()])).toEqual({
    id: 'd1', title: 'Learning to Wait', readDays: 4, totalDays: 14,
    createdAt: '2026-12-01T00:00:00.000Z', seriesStartDate: undefined,
    next: { dayNumber: 5, title: 'Day 5' },
  });
});

it('names the first unread day, and none when every written day is read', () => {
  const skipped = series();
  skipped.days = [...skipped.days].reverse().map((day) => ({ ...day, isRead: day.dayNumber !== 3 && day.dayNumber !== 5 }));
  expect(findReturningSeries([skipped])?.next).toEqual({ dayNumber: 3, title: 'Day 3' });
  expect(findReturningSeries([series({}, 5)])?.next).toBeUndefined();
  // An unread day with no title yet is not passed over for a later one.
  const untitled = series();
  untitled.days = untitled.days.map((day, i) => ({ ...day, isRead: i < 2, title: i === 2 ? '' : day.title }));
  expect(findReturningSeries([untitled])?.next).toBeUndefined();
});

it.each([
  ['an empty library', []],
  ['a series with no written day', [series({ days: [] })]],
  ['a paused series', [series({ archivedAt: '2026-12-02T00:00:00.000Z' })]],
  ['a finished series', [series({ totalDays: 5 }, 5)]],
  ['the sample reading of a new reader', [series({ id: 'onboarding-sample-1' })]],
  ['the sample reading as the server names it', [series({ title: 'Your First Devotional' })]],
])('offers nothing for %s', (_name, library) => {
  expect(findReturningSeries(library)).toBeNull();
});

it('says how far the reader got in plain words', () => {
  expect(returningProgressLabel({ readDays: 1, totalDays: 14 })).toBe('1 of 14 days read');
  expect(returningProgressLabel({ readDays: 0, totalDays: 7 })).toBe('7 days');
});
